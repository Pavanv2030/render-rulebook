import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { razorpayAdmin } from "./razorpay.ts";
import { operationsAdmin } from "./operations.ts";
import { pageBounds, uniqueOrderIds, claimReviewedOrder, readAllRows } from "../_shared/admin-operations.ts";
import { adminCors, adminLogin, authenticatedAdmin } from "../_shared/admin-auth.ts";
import { encryptLegacySessions } from "../_shared/session-crypto.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-admin-key",
};

async function sendTelegramDocument(botToken: string, chatId: string, fileUrl: string, caption: string, fileName: string) {
  const fileRes = await fetch(fileUrl);
  const fileBlob = await fileRes.blob();
  const formData = new FormData();
  formData.append("chat_id", chatId);
  formData.append("document", fileBlob, fileName);
  formData.append("caption", caption);
  formData.append("parse_mode", "Markdown");
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, { method: "POST", body: formData });
  return res.json();
}

async function sendTelegramMessage(botToken: string, chatId: string, text: string) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "Markdown" }),
  });
  return res.json();
}

Deno.serve(async (req) => {
  const corsHeaders = adminCors(req);
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ADMIN_PASSWORD = Deno.env.get("ADMIN_PASSWORD");
  const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const loginResponse = await adminLogin(req);
  if (loginResponse) return loginResponse;
  if (!await authenticatedAdmin(req)) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    if (req.method === "POST" && new URL(req.url).searchParams.get("action") === "encrypt_legacy_sessions") {
      return new Response(JSON.stringify(await encryptLegacySessions(supabase)), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const url = new URL(req.url);
    const action = url.searchParams.get("action");
    const paymentResponse = await razorpayAdmin(req, supabase, corsHeaders);
    if (paymentResponse) return paymentResponse;
    const operationsResponse = await operationsAdmin(req, supabase, corsHeaders);
    if (operationsResponse) return operationsResponse;

    // ========== GET ACTIONS ==========
    if (req.method === "GET" && action === "broadcast_audience") {
      const customers = await readAllRows(() => supabase.from("customers").select("telegram_id").order("id"));
      return new Response(JSON.stringify({ total: customers.filter((c: any) => /^\d+$/.test(c.telegram_id)).length }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    if (req.method === "GET" && action === "orders") {
      const status = url.searchParams.get("status");
      const paging = pageBounds(url.searchParams.get("page"));
      let query = supabase.from("orders").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(paging.start, paging.end);
      if (status && status !== "all") query = query.eq("status", status);
      const { data, error, count } = await query;
      if (error) throw error;

      // Enrich orders with customer info and purchase history
      const customerIds = [...new Set((data || []).map((o: any) => o.customer_id))];
      const { data: customersData } = await supabase.from("customers").select("telegram_id, username, first_name").in("telegram_id", customerIds);
      const allOrders = customerIds.length ? await readAllRows(() => supabase.from("orders").select("customer_id, amount, status, quantity").in("customer_id", customerIds).order("id")) : [];
      
      const customerMap: Record<string, any> = {};
      (customersData || []).forEach((c: any) => { customerMap[c.telegram_id] = c; });
      
      const customerHistory: Record<string, { total_orders: number; total_accounts: number; total_spent: number; delivered: number }> = {};
      (allOrders || []).forEach((o: any) => {
        if (!customerHistory[o.customer_id]) customerHistory[o.customer_id] = { total_orders: 0, total_accounts: 0, total_spent: 0, delivered: 0 };
        customerHistory[o.customer_id].total_orders++;
        customerHistory[o.customer_id].total_accounts += o.quantity;
        if (o.status === "delivered") { customerHistory[o.customer_id].delivered++; customerHistory[o.customer_id].total_spent += o.amount; }
      });

      const enrichedOrders = (data || []).map((o: any) => ({
        ...o,
        customer_username: customerMap[o.customer_id]?.username || o.username || null,
        customer_name: customerMap[o.customer_id]?.first_name || null,
        customer_history: customerHistory[o.customer_id] || { total_orders: 0, total_accounts: 0, total_spent: 0, delivered: 0 },
      }));

      const statuses = ["pending", "payment_received", "approved", "delivered", "rejected", "cancelled"];
      const statusCounts = Object.fromEntries(await Promise.all(statuses.map(async value => {
        const { count, error } = await supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", value);
        if (error) throw error;
        return [value, count || 0];
      })));
      return new Response(JSON.stringify({ orders: enrichedOrders, total: count || 0, page: paging.page, page_size: paging.page_size, statusCounts }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "customers") {
      const rawSearch = url.searchParams.get("search") || "";
      const paging = pageBounds(url.searchParams.get("page"));
      let query = supabase.from("customers").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(paging.start, paging.end);
      const search = rawSearch.replace(/[^A-Za-z0-9_@ -]/g, "").slice(0, 64);
      if (search) {
        query = query.or(`username.ilike.%${search}%,first_name.ilike.%${search}%,telegram_id.ilike.%${search}%`);
      }
      const { data, error, count } = await query;
      if (error) throw error;
      // Get order counts per customer
      const ids = (data || []).map((c: any) => c.telegram_id);
      const orders = ids.length ? await readAllRows(() => supabase.from("orders").select("customer_id, amount, status, quantity").in("customer_id", ids).order("id")) : [];
      const customerStats: Record<string, { total_orders: number; total_spent: number; delivered: number; total_accounts: number }> = {};
      (orders || []).forEach((o: any) => {
        if (!customerStats[o.customer_id]) customerStats[o.customer_id] = { total_orders: 0, total_spent: 0, delivered: 0, total_accounts: 0 };
        customerStats[o.customer_id].total_orders++;
        customerStats[o.customer_id].total_accounts += o.quantity;
        if (o.status === "delivered") {
          customerStats[o.customer_id].delivered++;
          customerStats[o.customer_id].total_spent += o.amount;
        }
      });
      return new Response(JSON.stringify({ customers: data, customerStats, total: count || 0, page: paging.page, page_size: paging.page_size }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "customer_orders") {
      const customerId = url.searchParams.get("customer_id");
      const data = await readAllRows(() => supabase.from("orders").select("*").eq("customer_id", customerId).order("created_at", { ascending: false }).order("id"));
      const error = null;
      if (error) throw error;
      return new Response(JSON.stringify({ orders: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "pricing") {
      const { data, error } = await supabase.from("country_pricing").select("*").order("country_name");
      if (error) throw error;
      return new Response(JSON.stringify({ pricing: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "inventory_list") {
      const country = url.searchParams.get("country");
      const type = url.searchParams.get("type");
      const status = url.searchParams.get("inv_status");
      const paging = pageBounds(url.searchParams.get("page"));
      let query = supabase.from("account_inventory").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(paging.start, paging.end);
      if (country && country !== "all") query = query.eq("country", country);
      if (type && type !== "all") query = query.eq("account_type", type);
      if (status && status !== "all") query = query.eq("status", status);
      const { data, error, count } = await query;
      if (error) throw error;
      return new Response(JSON.stringify({ inventory: data, total: count || 0, page: paging.page, page_size: paging.page_size }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (req.method === "GET" && action === "razorpay_payments") {
      const status = url.searchParams.get("rzp_status") || "all";
      let q = supabase.from("razorpay_payments").select("*").order("created_at", { ascending: false }).limit(500);
      if (status !== "all") q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      const rows = data || [];
      const totals = {
        total: rows.length,
        paid: rows.filter((r: any) => r.status === "paid").length,
        created: rows.filter((r: any) => r.status === "created").length,
        paid_amount: rows.filter((r: any) => r.status === "paid").reduce((s: number, r: any) => s + Number(r.amount || 0), 0),
      };
      return new Response(JSON.stringify({ payments: rows, totals }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }


    if (req.method === "GET" && action === "dashboard") {
      // Aggregate stats
      const allOrders = await readAllRows(() => supabase.from("orders").select("amount, status, created_at, country").order("id"));
      const allInventory = await readAllRows(() => supabase.from("account_inventory").select("country, account_type").eq("status", "available").order("id"));
      const { count: customerCount, error: customerError } = await supabase.from("customers").select("id", { count: "exact", head: true });
      if (customerError) throw customerError;

      const now = new Date();
      const todayStr = now.toISOString().split("T")[0];
      const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
      const monthAgo = new Date(now.getTime() - 30 * 86400000).toISOString();

      let totalRevenue = 0, todayRevenue = 0, weekRevenue = 0, monthRevenue = 0;
      let totalOrders = 0, todayOrders = 0, weekOrders = 0, monthOrders = 0;
      let deliveredCount = 0, pendingCount = 0;
      const countryRevenue: Record<string, number> = {};

      (allOrders || []).forEach((o: any) => {
        totalOrders++;
        const orderDate = o.created_at.split("T")[0];
        if (orderDate === todayStr) todayOrders++;
        if (o.created_at >= weekAgo) weekOrders++;
        if (o.created_at >= monthAgo) monthOrders++;

        if (o.status === "delivered") {
          deliveredCount++;
          totalRevenue += o.amount;
          if (orderDate === todayStr) todayRevenue += o.amount;
          if (o.created_at >= weekAgo) weekRevenue += o.amount;
          if (o.created_at >= monthAgo) monthRevenue += o.amount;
          countryRevenue[o.country] = (countryRevenue[o.country] || 0) + o.amount;
        }
        if (o.status === "pending" || o.status === "payment_received") pendingCount++;
      });

      // Stock levels
      const stockLevels: Record<string, { regular: number; aged: number }> = {};
      (allInventory || []).forEach((i: any) => {
        if (!stockLevels[i.country]) stockLevels[i.country] = { regular: 0, aged: 0 };
        stockLevels[i.country][i.account_type as "regular" | "aged"]++;
      });

      const topCountries = Object.entries(countryRevenue)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 10)
        .map(([country, revenue]) => ({ country, revenue }));

      return new Response(JSON.stringify({
        totalRevenue, todayRevenue, weekRevenue, monthRevenue,
        totalOrders, todayOrders, weekOrders, monthOrders,
        deliveredCount, pendingCount,
        totalCustomers: customerCount || 0,
        dailyStats: Object.entries(allOrders.reduce((acc: any, o: any) => {
          const day = o.created_at.slice(0, 10);
          acc[day] ||= { orders: 0, delivered: 0, revenue: 0 };
          acc[day].orders++;
          if (o.status === "delivered") { acc[day].delivered++; acc[day].revenue += Number(o.amount); }
          return acc;
        }, {})).sort(([a], [b]) => b.localeCompare(a)).map(([date, values]: any) => ({ date, ...values })),
        topCountries, stockLevels,
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ========== POST ACTIONS ==========
    if (req.method === "POST") {
      const contentType = req.headers.get("content-type") || "";

      if (contentType.includes("multipart/form-data")) {
        const formData = await req.formData();
        const orderId = formData.get("orderId") as string;
        const file = formData.get("file") as File;
        if (!orderId || !file) {
          return new Response(JSON.stringify({ error: "orderId and file required" }), {
            status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        if (!/^[A-Za-z0-9_-]{1,64}$/.test(orderId)) {
          return new Response(JSON.stringify({ error: "Invalid orderId" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const safeName = String(file.name || "delivery.zip").split(/[\\/]/).pop()!.replace(/[^A-Za-z0-9._-]/g, "_");
        const allowedExt = /\.(zip|session|txt|json|rar|7z)$/i;
        if (!allowedExt.test(safeName) || safeName.startsWith(".") || file.size > 50 * 1024 * 1024) {
          return new Response(JSON.stringify({ error: "File type or size not allowed (max 50 MB)" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const filePath = `orders/${orderId}/${safeName}`;
        const { error: uploadError } = await supabase.storage.from("account-files").upload(filePath, file, { upsert: true });
        if (uploadError) throw uploadError;

        await supabase.from("orders").update({ delivery_file_path: filePath, status: "delivered", delivered_at: new Date().toISOString() }).eq("order_id", orderId);

        if (BOT_TOKEN) {
          const { data: order } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, country").eq("order_id", orderId).single();
          if (order && order.customer_id && !order.customer_id.startsWith("web_")) {
            const { data: signedData } = await supabase.storage.from("account-files").createSignedUrl(filePath, 600);
            if (signedData?.signedUrl) {
              try {
                await sendTelegramDocument(BOT_TOKEN, order.customer_id, signedData.signedUrl,
                  `✅ *Order Delivered!*\n\n🆔 Order: \`${order.order_id}\`\n🌍 Country: ${order.country}\n📦 ${order.quantity}x ${order.account_type} accounts\n\n📥 Your accounts are attached above.\nThank you! 🚀\n\nType /start to order more!`,
                  safeName);
              } catch (e) { console.error("Failed to send Telegram document:", e); }
            }
          }
        }
        return new Response(JSON.stringify({ success: true, filePath }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      const body = await req.json();

      if (body.action === "approve_payment") {
        const { orderId } = body;
        const claimed = await claimReviewedOrder(supabase, orderId, "approved");
        if (!claimed) return new Response(JSON.stringify({ error: "Order is no longer eligible for approval. Refresh the orders list." }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });

        // Notify customer about approval
        if (BOT_TOKEN) {
          const { data: ord } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, amount, country").eq("order_id", orderId).single();
          if (ord && ord.customer_id && !ord.customer_id.startsWith("web_")) {
            await sendTelegramMessage(BOT_TOKEN, ord.customer_id,
              `✅ *Payment Approved!*\n\n` +
              `🆔 Order: \`${ord.order_id}\`\n` +
              `📦 ${ord.quantity}x ${ord.account_type}\n` +
              `💰 ₹${ord.amount}\n\n` +
              `⏳ Preparing your accounts for delivery...\nYou'll receive them shortly! 🚀`
            );
          }
        }

        const autoDeliverUrl = `${SUPABASE_URL}/functions/v1/auto-deliver`;
        const deliverRes = await fetch(autoDeliverUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            ...(ADMIN_PASSWORD ? { "x-admin-key": ADMIN_PASSWORD } : {}),
          },
          body: JSON.stringify({ orderId }),
        });
        const deliverResult = await deliverRes.json();
        return new Response(JSON.stringify(deliverResult), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "reject_payment") {
        const { orderId, reason } = body;
        const claimed = await claimReviewedOrder(supabase, orderId, "rejected");
        if (!claimed) return new Response(JSON.stringify({ error: "Order is no longer eligible for rejection. Refresh the orders list." }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (BOT_TOKEN) {
          const { data: order } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, amount").eq("order_id", orderId).single();
          if (order && order.customer_id && !order.customer_id.startsWith("web_")) {
            await sendTelegramMessage(BOT_TOKEN, order.customer_id,
              `❌ *Payment Declined*\n\n🆔 Order: \`${order.order_id}\`\n📦 ${order.quantity}x ${order.account_type}\n💰 ₹${order.amount}\n\n${reason ? `📝 Reason: ${reason}\n\n` : ""}Please re-check your payment and try again.\nType /start to place a new order.`);
          }
        }
        const { data: order } = await supabase.from("orders").select("customer_id").eq("order_id", orderId).single();
        if (order) {
          await supabase.from("conversation_states").update({ state: "idle", pending_order_id: null, updated_at: new Date().toISOString() }).eq("chat_id", order.customer_id);
        }
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "update_status") {
        const { orderId, status } = body;
        const updateData: any = { status };
        if (status === "delivered") updateData.delivered_at = new Date().toISOString();
        const { error } = await supabase.from("orders").update(updateData).eq("order_id", orderId);
        if (error) throw error;

        // Notify customer about status change
        if (BOT_TOKEN) {
          const { data: ord } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, amount").eq("order_id", orderId).single();
          if (ord && ord.customer_id && !ord.customer_id.startsWith("web_")) {
            const statusMessages: Record<string, string> = {
              approved: `✅ *Payment Approved!*\n\n🆔 Order: \`${ord.order_id}\`\n📦 ${ord.quantity}x ${ord.account_type}\n💰 ₹${ord.amount}\n\n⏳ Preparing your accounts... You'll receive them shortly! 🚀`,
              delivered: `📦 *Order Delivered!*\n\n🆔 Order: \`${ord.order_id}\`\n📦 ${ord.quantity}x ${ord.account_type}\n💰 ₹${ord.amount}\n\n✅ Your accounts have been delivered! Check your messages above.\nType /start to order more! 🎉`,
              rejected: `❌ *Order Rejected*\n\n🆔 Order: \`${ord.order_id}\`\n📦 ${ord.quantity}x ${ord.account_type}\n💰 ₹${ord.amount}\n\nPlease contact support or try again.\nType /start to place a new order.`,
              cancelled: `🚫 *Order Cancelled*\n\n🆔 Order: \`${ord.order_id}\`\n📦 ${ord.quantity}x ${ord.account_type}\n💰 ₹${ord.amount}\n\nType /start to place a new order.`,
            };
            const msg = statusMessages[status];
            if (msg) await sendTelegramMessage(BOT_TOKEN, ord.customer_id, msg);
          }
        }

        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "get_download_url") {
        const { filePath } = body;
        const { data, error } = await supabase.storage.from("account-files").createSignedUrl(filePath, 3600);
        if (error) throw error;
        return new Response(JSON.stringify({ url: data.signedUrl }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Update pricing
      if (body.action === "update_pricing") {
        const { pricing } = body;
        for (const p of pricing) {
          const updateData: any = { updated_at: new Date().toISOString() };
          if (p.regular_price !== undefined) updateData.regular_price = p.regular_price;
          if (p.aged_price !== undefined) updateData.aged_price = p.aged_price;
          if (p.regular_price_usdt !== undefined) updateData.regular_price_usdt = p.regular_price_usdt;
          if (p.aged_price_usdt !== undefined) updateData.aged_price_usdt = p.aged_price_usdt;
          await supabase.from("country_pricing").update(updateData).eq("country_code", p.country_code);
        }
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Delete inventory items
      if (body.action === "delete_inventory") {
        const { ids } = body; // Array of inventory IDs
        // Delete from storage too
        const { data: items } = await supabase.from("account_inventory").select("file_path").in("id", ids);
        if (items && items.length > 0) {
          const paths = items.map((i: any) => i.file_path);
          await supabase.storage.from("account-files").remove(paths);
        }
        const { error } = await supabase.from("account_inventory").delete().in("id", ids);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true, deleted: ids.length }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Add country
      if (body.action === "add_country") {
        const { country_code, country_name, flag, regular_price, aged_price, regular_price_usdt, aged_price_usdt } = body;
        if (!country_code || !country_name) {
          return new Response(JSON.stringify({ error: "country_code and country_name required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { error } = await supabase.from("country_pricing").upsert({
          country_code: country_code.toUpperCase(),
          country_name,
          flag: flag || "🌍",
          regular_price: regular_price || 50,
          aged_price: aged_price || 100,
          regular_price_usdt: regular_price_usdt || 0,
          aged_price_usdt: aged_price_usdt || 0,
          updated_at: new Date().toISOString(),
        }, { onConflict: "country_code" });
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Remove country
      if (body.action === "remove_country") {
        const { country_code } = body;
        if (!country_code) {
          return new Response(JSON.stringify({ error: "country_code required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        // Check if there's inventory or orders for this country
        const { data: invCheck } = await supabase.from("account_inventory").select("id").eq("country", country_code).eq("status", "available").limit(1);
        if (invCheck && invCheck.length > 0) {
          return new Response(JSON.stringify({ error: "Cannot remove country with available inventory. Delete inventory first." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { error } = await supabase.from("country_pricing").delete().eq("country_code", country_code);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Broadcast message — run in background to avoid connection timeout on large lists
      if (body.action === "broadcast") {
        const { message } = body;
        if (!BOT_TOKEN) {
          return new Response(JSON.stringify({ error: "Bot token not configured" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const customers = await readAllRows(() => supabase.from("customers").select("telegram_id").not("telegram_id", "is", null).order("id"));
        const recipients = (customers || []).filter((c: any) => {
          const id = String(c.telegram_id || "");
          return /^\d+$/.test(id); // only real numeric Telegram IDs
        });
        const skipped = (customers || []).length - recipients.length;

        // Background task — do not await
        const task = (async () => {
          let sent = 0, failed = 0;
          for (const c of recipients) {
            let attempt = 0;
            while (attempt < 3) {
              try {
                const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ chat_id: c.telegram_id, text: message }),
                });
                const data = await res.json();
                if (data.ok) { sent++; break; }
                if (res.status === 429) {
                  const retry = (data.parameters?.retry_after || 1) * 1000;
                  await new Promise((r) => setTimeout(r, retry));
                  attempt++;
                  continue;
                }
                failed++;
                break;
              } catch {
                attempt++;
                if (attempt >= 3) failed++;
              }
            }
            await new Promise((r) => setTimeout(r, 40));
          }
          console.log(`Broadcast complete: sent=${sent} failed=${failed} total=${recipients.length}`);
        })();
        // @ts-ignore EdgeRuntime exists on Supabase Deno
        if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(task);

        return new Response(JSON.stringify({
          success: true,
          queued: true,
          total: recipients.length,
          skipped,
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // ========== CRYPTO WALLETS ==========
      if (body.action === "get_crypto_wallets") {
        const { data, error } = await supabase.from("crypto_wallets").select("*").order("coin_symbol");
        if (error) throw error;
        return new Response(JSON.stringify({ wallets: data }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "add_crypto_wallet") {
        const { coin_name, coin_symbol, network, wallet_address } = body;
        if (!coin_name || !coin_symbol || !wallet_address) {
          return new Response(JSON.stringify({ error: "coin_name, coin_symbol, and wallet_address required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { error } = await supabase.from("crypto_wallets").insert({
          coin_name, coin_symbol: coin_symbol.toUpperCase(), network: network || "", wallet_address, is_active: true,
        });
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "update_crypto_wallet") {
        const { id, coin_name, coin_symbol, network, wallet_address, is_active } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const updateData: any = { updated_at: new Date().toISOString() };
        if (coin_name !== undefined) updateData.coin_name = coin_name;
        if (coin_symbol !== undefined) updateData.coin_symbol = coin_symbol.toUpperCase();
        if (network !== undefined) updateData.network = network;
        if (wallet_address !== undefined) updateData.wallet_address = wallet_address;
        if (is_active !== undefined) updateData.is_active = is_active;
        const { error } = await supabase.from("crypto_wallets").update(updateData).eq("id", id);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "delete_crypto_wallet") {
        const { id } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { error } = await supabase.from("crypto_wallets").delete().eq("id", id);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // ========== UPI WALLETS ==========
      if (body.action === "add_upi_wallet") {
        const { upi_id, display_name } = body;
        if (!upi_id) return new Response(JSON.stringify({ error: "upi_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { error } = await supabase.from("upi_wallets").insert({ upi_id, display_name: display_name || "", is_active: true });
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "update_upi_wallet") {
        const { id, upi_id, display_name, is_active } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const updateData: any = { updated_at: new Date().toISOString() };
        if (upi_id !== undefined) updateData.upi_id = upi_id;
        if (display_name !== undefined) updateData.display_name = display_name;
        if (is_active !== undefined) updateData.is_active = is_active;
        const { error } = await supabase.from("upi_wallets").update(updateData).eq("id", id);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "delete_upi_wallet") {
        const { id } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { error } = await supabase.from("upi_wallets").delete().eq("id", id);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (body.action === "block_customer") {
        const { telegram_id, block } = body;
        if (!telegram_id) return new Response(JSON.stringify({ error: "telegram_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { error } = await supabase.from("customers").update({ is_blocked: block }).eq("telegram_id", telegram_id);
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "send_customer_message") {
        const { telegram_id, message } = body;
        if (!telegram_id || !message || !BOT_TOKEN) return new Response(JSON.stringify({ error: "telegram_id, message required and bot token must be set" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        try {
          const sent = await sendTelegramMessage(BOT_TOKEN, telegram_id, message);
          if (!sent.ok) throw new Error("Telegram did not accept the message");
          return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        } catch (e) {
          return new Response(JSON.stringify({ error: "Failed to send message" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }

      if (body.action === "bulk_approve") {
        const { orderIds } = body;
        const ids = uniqueOrderIds(orderIds);
        let delivered = 0, failed = 0, skipped = 0, errors: string[] = [];
        for (const orderId of ids) {
          try {
            const claimed = await claimReviewedOrder(supabase, orderId, "approved");
            if (!claimed) { skipped++; errors.push(`${orderId}: no longer eligible; not changed`); continue; }
            if (BOT_TOKEN) {
              const { data: ord } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, amount, country").eq("order_id", orderId).single();
              if (ord && ord.customer_id && !ord.customer_id.startsWith("web_")) {
                await sendTelegramMessage(BOT_TOKEN, ord.customer_id, `✅ *Payment Approved!*\n\n🆔 Order: \`${ord.order_id}\`\n📦 ${ord.quantity}x ${ord.account_type}\n💰 ₹${ord.amount}\n\n⏳ Preparing your accounts...`);
              }
            }
            const autoDeliverUrl = `${SUPABASE_URL}/functions/v1/auto-deliver`;
            const deliverRes = await fetch(autoDeliverUrl, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, ...(ADMIN_PASSWORD ? { "x-admin-key": ADMIN_PASSWORD } : {}) }, body: JSON.stringify({ orderId }) });
            const deliverResult = await deliverRes.json();
            if (deliverResult.success) delivered++;
            else { failed++; errors.push(`${orderId}: ${deliverResult.error || "failed"}`); }
          } catch (e) { failed++; errors.push(`${orderId}: ${(e as Error).message}`); }
        }
        return new Response(JSON.stringify({ success: true, delivered, failed, skipped, errors }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // ========== WALLET / TOP-UPS ==========
      if (body.action === "list_topups") {
        const status = (body.status as string) || "pending";
        const paging = pageBounds(body.page);
        let q = supabase.from("wallet_topup_requests").select("*", { count: "exact" }).order("created_at", { ascending: false }).order("id").range(paging.start, paging.end);
        if (status !== "all") q = q.eq("status", status);
        const { data, error, count } = await q;
        if (error) throw error;
        return new Response(JSON.stringify({ topups: data || [], total: count || 0, page: paging.page, page_size: paging.page_size }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "approve_topup") {
        const { id, note } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { data: tu, error: tuErr } = await supabase.from("wallet_topup_requests").select("*").eq("id", id).single();
        if (tuErr || !tu) throw tuErr || new Error("Top-up not found");
        if (tu.status !== "pending") {
          return new Response(JSON.stringify({ error: `Already ${tu.status}` }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const { error: rpcErr } = await supabase.rpc("adjust_wallet_balance", {
          _telegram_id: tu.telegram_id, _currency: tu.currency, _delta: Number(tu.amount),
          _type: "topup", _reference_id: tu.id, _note: note || `Top-up ${tu.payment_method}`,
        });
        if (rpcErr) throw rpcErr;
        await supabase.from("wallet_topup_requests").update({ status: "approved", admin_notes: note || null, resolved_at: new Date().toISOString() }).eq("id", id);
        if (BOT_TOKEN && !tu.telegram_id.startsWith("web_")) {
          await sendTelegramMessage(BOT_TOKEN, tu.telegram_id,
            `✅ *Top-up Approved!*\n\n💰 +${tu.currency === "INR" ? "₹" : "$"}${Number(tu.amount).toFixed(2)} ${tu.currency} added to your wallet.\n\nUse /wallet to view balance.`);
        }
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "reject_topup") {
        const { id, reason } = body;
        if (!id) return new Response(JSON.stringify({ error: "id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { data: tu, error: rejectError } = await supabase.from("wallet_topup_requests").update({ status: "rejected", admin_notes: reason || null, resolved_at: new Date().toISOString() }).eq("id", id).eq("status", "pending").select("*").maybeSingle();
        if (rejectError) throw rejectError;
        if (!tu) return new Response(JSON.stringify({ error: "Top-up is no longer pending" }), { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        if (tu && BOT_TOKEN && !tu.telegram_id.startsWith("web_")) {
          await sendTelegramMessage(BOT_TOKEN, tu.telegram_id,
            `❌ *Top-up Rejected*\n\n${tu.currency === "INR" ? "₹" : "$"}${Number(tu.amount).toFixed(2)} ${tu.currency}${reason ? `\n\n📝 ${reason}` : ""}\n\nContact support if you believe this is a mistake.`);
        }
        return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      // Normalize admin input → real telegram_id stored in DB.
      // Accepts: numeric id, web_xxx, @username, t.me/username, https://t.me/username, customer_code.
      // Falls back to Telegram getChat to resolve unknown @usernames and auto-create a customer row.
      const resolveTelegramId = async (raw: string): Promise<{ id: string | null; error?: string }> => {
        if (!raw) return { id: null, error: "empty" };
        let v = String(raw).trim();
        v = v.replace(/^https?:\/\//i, "").replace(/^t\.me\//i, "").replace(/^telegram\.me\//i, "");
        v = v.replace(/\/+$/, "").split("?")[0];
        if (/^\d+$/.test(v) || /^web_/i.test(v)) return { id: v };
        const uname = v.replace(/^@/, "");
        if (!uname || !/^[A-Za-z0-9_-]{1,64}$/.test(uname)) return { id: null, error: "invalid" };
        const { data: c } = await supabase.from("customers")
          .select("telegram_id")
          .or(`username.ilike.${uname},customer_code.ilike.${uname}`)
          .not("telegram_id", "is", null)
          .limit(1)
          .maybeSingle();
        if (c?.telegram_id) return { id: c.telegram_id };

        // Fallback: ask Telegram for the chat info by @username and auto-create customer row.
        if (BOT_TOKEN && /^[a-zA-Z0-9_]{3,32}$/.test(uname)) {
          try {
            const tgRes = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChat`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chat_id: `@${uname}` }),
            });
            const tgJson = await tgRes.json();
            if (tgJson?.ok && tgJson.result?.id) {
              const tgId = String(tgJson.result.id);
              await supabase.from("customers").upsert({
                telegram_id: tgId,
                username: tgJson.result.username || uname,
                first_name: tgJson.result.first_name || null,
                last_name: tgJson.result.last_name || null,
              }, { onConflict: "telegram_id" });
              return { id: tgId };
            }
          } catch (_e) { /* fall through */ }
        }
        return { id: null, error: `No customer found for "${raw}". The user must /start the bot at least once, or provide their numeric telegram_id / customer code.` };
      };

      if (body.action === "adjust_balance") {
        const { telegram_id, currency, delta, note } = body;
        if (!telegram_id || !currency || delta === undefined) {
          return new Response(JSON.stringify({ error: "telegram_id, currency, delta required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const d = Number(delta);
        if (!isFinite(d) || d === 0) {
          return new Response(JSON.stringify({ error: "Invalid delta" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const resolved = await resolveTelegramId(telegram_id);
        if (!resolved.id) {
          return new Response(JSON.stringify({ error: resolved.error || "Could not resolve user" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const realId = resolved.id;
        const { error: rpcErr } = await supabase.rpc("adjust_wallet_balance", {
          _telegram_id: realId, _currency: currency, _delta: d,
          _type: d > 0 ? "admin_credit" : "admin_debit", _reference_id: null, _note: note || "Manual adjustment by admin",
        });
        if (rpcErr) throw rpcErr;
        if (BOT_TOKEN && !realId.startsWith("web_")) {
          const sym = currency === "INR" ? "₹" : "$";
          await sendTelegramMessage(BOT_TOKEN, realId,
            `${d > 0 ? "💰 *Wallet Credited*" : "💸 *Wallet Debited*"}\n\n${d > 0 ? "+" : ""}${sym}${Math.abs(d).toFixed(2)} ${currency}\n${note ? `📝 ${note}\n\n` : ""}Use /wallet to view balance.`);
        }
        return new Response(JSON.stringify({ success: true, telegram_id: realId }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "get_user_wallet") {
        const { telegram_id } = body;
        if (!telegram_id) return new Response(JSON.stringify({ error: "telegram_id required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const resolved = await resolveTelegramId(telegram_id);
        if (!resolved.id) {
          return new Response(JSON.stringify({ error: resolved.error || "Not found", wallet: { balance_inr: 0, balance_usdt: 0 }, transactions: [] }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
        const realId = resolved.id;
        const { data: w } = await supabase.from("customer_wallets").select("*").eq("telegram_id", realId).maybeSingle();
        const { data: tx } = await supabase.from("wallet_transactions").select("*").eq("telegram_id", realId).order("created_at", { ascending: false }).limit(50);
        return new Response(JSON.stringify({ telegram_id: realId, wallet: w || { balance_inr: 0, balance_usdt: 0 }, transactions: tx || [] }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "search_user") {
        const q = String(body.q || "").replace(/[^A-Za-z0-9_@ -]/g, "").slice(0, 64);
        if (!q) return new Response(JSON.stringify({ users: [] }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
        const { data } = await supabase.from("customers").select("telegram_id, customer_code, username, first_name").or(`telegram_id.ilike.%${q}%,customer_code.ilike.%${q}%,username.ilike.%${q}%`).limit(20);
        return new Response(JSON.stringify({ users: data || [] }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      if (body.action === "bulk_reject") {
        const { orderIds, reason } = body;
        const ids = uniqueOrderIds(orderIds);
        let rejected = 0, skipped = 0;
        for (const orderId of ids) {
          const claimed = await claimReviewedOrder(supabase, orderId, "rejected");
          if (!claimed) { skipped++; continue; }
          if (BOT_TOKEN) {
            const { data: order } = await supabase.from("orders").select("customer_id, order_id, quantity, account_type, amount").eq("order_id", orderId).single();
            if (order && order.customer_id && !order.customer_id.startsWith("web_")) {
              await sendTelegramMessage(BOT_TOKEN, order.customer_id, `❌ *Payment Declined*\n\n🆔 Order: \`${order.order_id}\`\n📦 ${order.quantity}x ${order.account_type}\n💰 ₹${order.amount}\n\n${reason ? `📝 Reason: ${reason}\n\n` : ""}Type /start to place a new order.`);
            }
          }
          const { data: order } = await supabase.from("orders").select("customer_id").eq("order_id", orderId).single();
          if (order) await supabase.from("conversation_states").update({ state: "idle", pending_order_id: null, updated_at: new Date().toISOString() }).eq("chat_id", order.customer_id);
          rejected++;
        }
        return new Response(JSON.stringify({ success: true, rejected, skipped }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }
    if (req.method === "GET" && action === "crypto_wallets") {
      const { data, error } = await supabase.from("crypto_wallets").select("*").order("coin_symbol");
      if (error) throw error;
      return new Response(JSON.stringify({ wallets: data }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // GET UPI wallets
    if (req.method === "GET" && action === "upi_wallets") {
      const { data, error } = await supabase.from("upi_wallets").select("*").order("created_at");
      if (error) throw error;
      return new Response(JSON.stringify({ wallets: data }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Admin API error:", error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
