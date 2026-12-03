import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { merchantName } from "@/lib/merchant";
import { findSubscriptions, subscriptionTotals } from "@/lib/subscriptions";
import type { Transaction } from "@/lib/types";
import { parseStatement } from "@/lib/csv";
import { applyRules } from "@/lib/pipeline";

function load(file: string): Transaction[] {
  const parsed = parseStatement(readFileSync(`public/samples/${file}`, "utf8"), file);
  return applyRules(parsed.transactions).rows.map((r, i) => ({ ...r, id: String(i) }));
}

describe("merchant names", () => {
  it("cleans Indian bank narrations", () => {
    expect(merchantName("UPI-JIO PREPAID RECHARGE")).toBe("Jio Prepaid Recharge");
    expect(merchantName("ACH D- BAJAJ FINANCE LTD-EMI")).toBe("Bajaj Finance");
    expect(merchantName("NETFLIX.COM")).toBe("Netflix");
    expect(merchantName("UPI-RAMESH PATEL-RENT FLAT 302-HDFC0001234")).toBe("Ramesh Patel Rent Flat");
    expect(merchantName("SWIGGY BANGALORE")).toBe("Swiggy Bangalore");
  });
});

describe("subscription finder", () => {
  it("finds streaming subscriptions on the card but not food delivery habits", () => {
    const subs = findSubscriptions(load("icici-credit-card.csv"));
    const names = subs.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["Netflix", "Spotify", "Jiohotstar", "Cult.Fit Gym Membership"]));
    expect(names.some((n) => /swiggy|zomato|blinkit/i.test(n))).toBe(false);
    const netflix = subs.find((s) => s.name === "Netflix")!;
    expect(netflix.cadence).toBe("monthly");
    expect(netflix.yearlyCost).toBeCloseTo(netflix.amount * 12, 1);
  });

  it("marks EMIs, SIPs and bills on the savings account", () => {
    const subs = findSubscriptions(load("hdfc-savings.csv"));
    const by = (re: RegExp) => subs.find((s) => re.test(s.name));
    expect(by(/bajaj/i)).toMatchObject({ kind: "emi", autoDebit: true });
    expect(by(/zerodha/i)).toMatchObject({ kind: "investment" });
    expect(by(/airtel/i)).toBeTruthy();
    expect(subs.some((s) => /atm|cash/i.test(s.name))).toBe(false);
    const t = subscriptionTotals(subs);
    expect(t.yearly).toBeCloseTo(t.monthly * 12, 0);
  });
});
