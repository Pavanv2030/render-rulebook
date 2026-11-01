import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HelmetProvider } from "react-helmet-async";
import { afterEach, expect, it, vi } from "vitest";
import Admin from "./Admin";

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("canceling a top-up rejection submits no rejection or balance change", async () => {
  const submitted: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, options?: RequestInit) => {
    const body = options?.body ? JSON.parse(String(options.body)) : {};
    if (body.action) submitted.push(body.action);
    const response = url.includes("action=login") ? { token: "test-session-token" } : body.action === "list_topups" ? { total: 1, topups: [{ id: "topup1", telegram_id: "123", amount: 50, currency: "INR", payment_method: "upi", status: "pending", created_at: "2026-11-01T00:00:00Z" }] }
      : url.includes("action=dashboard") ? { topCountries: [], stockLevels: {}, totalRevenue: 0, todayRevenue: 0, weekRevenue: 0, monthRevenue: 0, totalOrders: 0, todayOrders: 0, weekOrders: 0, monthOrders: 0, deliveredCount: 0, pendingCount: 0, totalCustomers: 0 }
      : { orders: [], pricing: [], total: 0 };
    return { status: 200, ok: true, json: async () => response };
  }));
  vi.spyOn(window, "prompt").mockReturnValue(null);
  render(<HelmetProvider><Admin /></HelmetProvider>);
  fireEvent.change(screen.getByPlaceholderText("Enter admin password"), { target: { value: "test-only" } });
  fireEvent.submit(screen.getByPlaceholderText("Enter admin password").closest("form") as HTMLFormElement);
  fireEvent.click(await screen.findByRole("button", { name: /^Wallets$/ }));
  fireEvent.click(await screen.findByRole("button", { name: /^Reject$/ }));
  await waitFor(() => expect(window.prompt).toHaveBeenCalledTimes(1));
  expect(submitted).toEqual(["list_topups"]);
});

it("never restores a reusable admin password from browser storage", async () => {
  localStorage.setItem("admin_key", "legacy-password");
  const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  render(<HelmetProvider><Admin /></HelmetProvider>);
  await waitFor(() => expect(localStorage.getItem("admin_key")).toBeNull());
  expect(fetchMock).not.toHaveBeenCalled();
});