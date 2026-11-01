import { describe, expect, it } from "vitest";
import { claimReviewedOrder, pageBounds, readAllRows, uniqueOrderIds } from "../../supabase/functions/_shared/admin-operations";

function fakeOrders(rows: any[]) {
  return { from: () => {
    const filters: ((row: any) => boolean)[] = [];
    let update: any;
    const query: any = {
      update: (value: any) => { update = value; return query; },
      eq: (key: string, value: unknown) => { filters.push(row => row[key] === value); return query; },
      is: (key: string, value: unknown) => { filters.push(row => row[key] === value); return query; },
      select: () => query,
      maybeSingle: async () => {
        const row = rows.find(row => filters.every(test => test(row)));
        if (row) Object.assign(row, update);
        return { data: row || null, error: null };
      },
    };
    return query;
  } };
}

describe("admin operational rules", () => {
  it("pages beyond the old 500-row boundary without overlap", () => {
    expect(pageBounds(10)).toEqual({ page: 10, page_size: 50, start: 450, end: 499 });
    expect(pageBounds(11)).toEqual({ page: 11, page_size: 50, start: 500, end: 549 });
    expect(pageBounds(-1).page).toBe(1);
    expect(pageBounds("bad").page).toBe(1);
  });
  it("reads all 1201 rows for complete summaries", async () => {
    const rows = Array.from({ length: 1201 }, (_, id) => ({ id }));
    const result = await readAllRows(() => ({ range: async (start: number, end: number) => ({ data: rows.slice(start, end + 1) }) }));
    expect(result).toHaveLength(1201);
    expect(result[1200].id).toBe(1200);
  });
  it("removes duplicate order IDs before processing", () => {
    expect(uniqueOrderIds(["ORD1", "ORD1", "ORD2"])).toEqual(["ORD1", "ORD2"]);
    expect(() => uniqueOrderIds(["invalid/id"])).toThrow();
  });
  for (const status of ["pending", "approved", "delivered", "rejected", "cancelled"]) {
    it(`cannot bulk approve or reject an order already ${status}`, async () => {
      const row = { order_id: "ORD1", status, delivered_at: null, delivery_file_path: null };
      const db = fakeOrders([row]);
      expect(await claimReviewedOrder(db, "ORD1", "approved")).toBeNull();
      expect(await claimReviewedOrder(db, "ORD1", "rejected")).toBeNull();
      expect(row.status).toBe(status);
    });
  }
  it("allows only one concurrent approval or rejection to claim a reviewed payment", async () => {
    const row = { order_id: "ORD1", status: "payment_received", delivered_at: null, delivery_file_path: null };
    const results = await Promise.all([claimReviewedOrder(fakeOrders([row]), "ORD1", "approved"), claimReviewedOrder(fakeOrders([row]), "ORD1", "rejected")]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(row.status).toBe("approved");
  });
  it("never claims an order with delivery evidence", async () => {
    const row = { order_id: "ORD1", status: "payment_received", delivered_at: null, delivery_file_path: "orders/ORD1.zip" };
    expect(await claimReviewedOrder(fakeOrders([row]), "ORD1", "approved")).toBeNull();
    expect(row.status).toBe("payment_received");
  });
});