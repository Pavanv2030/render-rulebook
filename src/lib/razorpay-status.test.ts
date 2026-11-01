import { describe, expect, it } from "vitest";
import { classifyProviderCheck } from "../../supabase/functions/_shared/razorpay-status";

describe("Razorpay observational checks", () => {
  it("requires the entire stored amount before confirming captured", () => {
    expect(classifyProviderCheck({}, [{ status: "captured", amount: 4999 }], 50).status).toBe("amount_mismatch");
    expect(classifyProviderCheck({}, [{ id: "pay_1", status: "captured", amount: 5000 }], 50).status).toBe("captured");
  });
  it("does not treat authorization as completed payment", () => {
    expect(classifyProviderCheck({}, [{ status: "authorized", amount: 5000 }], 50).status).toBe("authorized");
  });
  it("distinguishes a failed attempt from a closed request", () => {
    expect(classifyProviderCheck({ status: "active" }, [{ status: "failed" }], 50).status).toBe("failed_attempt");
    expect(classifyProviderCheck({ status: "closed" }, [{ status: "failed" }], 50).status).toBe("expired");
  });
  it("checks captured payments before expiration", () => {
    expect(classifyProviderCheck({ status: "closed" }, [{ status: "captured", amount: 5000 }], 50).status).toBe("captured");
  });
  it("expires at the provider closing time", () => {
    expect(classifyProviderCheck({ close_by: 100 }, [], 50, 99999).status).toBe("pending");
    expect(classifyProviderCheck({ close_by: 100 }, [], 50, 100000).status).toBe("expired");
  });
});