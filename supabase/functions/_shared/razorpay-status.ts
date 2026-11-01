export function classifyProviderCheck(qr: { status?: string; close_by?: number }, payments: Array<{ id?: string; status?: string; amount?: number }>, expectedInr: number, now = Date.now()) {
  const captured = payments.find(p => p.status === "captured" && Number(p.amount) >= Math.round(expectedInr * 100));
  if (captured) return { status: "captured", paymentId: captured.id, message: "Razorpay confirms payment. Wallet credit and delivery are shown separately; this check changes neither." };
  if (payments.some(p => p.status === "captured")) return { status: "amount_mismatch", message: "Captured payment does not cover the requested amount. Review required." };
  if (payments.some(p => p.status === "authorized")) return { status: "authorized", message: "Payment is authorized but not yet captured." };
  if (qr.status === "closed" || (qr.close_by && qr.close_by * 1000 <= now)) return { status: "expired", message: "Request is closed without a matching captured payment." };
  if (payments.some(p => p.status === "failed")) return { status: "failed_attempt", message: "A failed attempt was found. The request may still accept payment." };
  return { status: "pending", message: "No captured payment found. No balances or orders were changed." };
}