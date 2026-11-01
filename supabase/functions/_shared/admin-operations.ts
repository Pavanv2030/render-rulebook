export function pageBounds(value: unknown) {
  const parsed = Number(value);
  const page = Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 1000000) : 1;
  return { page, page_size: 50, start: (page - 1) * 50, end: page * 50 - 1 };
}

export function uniqueOrderIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50 || value.some(id => typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id))) {
    throw new Error("Select between 1 and 50 valid orders");
  }
  return [...new Set(value)];
}

// Both single and bulk actions use the same conditional update. Only its winner may deliver or notify.
export async function claimReviewedOrder(db: any, orderId: string, status: "approved" | "rejected") {
  const { data, error } = await db.from("orders").update({ status })
    .eq("order_id", orderId).eq("status", "payment_received")
    .is("delivered_at", null).is("delivery_file_path", null).select("*").maybeSingle();
  if (error) throw error;
  return data;
}

export async function readAllRows(makeQuery: () => any) {
  const rows: any[] = [];
  for (let start = 0; ; start += 500) {
    const { data, error } = await makeQuery().range(start, start + 499);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < 500) return rows;
  }
}