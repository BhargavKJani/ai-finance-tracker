import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseStatement, detectDateOrder } from "@/lib/csv";
import { formatMoney } from "@/lib/format";
import { categorizeByRules } from "@/lib/categories";

const load = (f: string) => parseStatement(readFileSync(`public/samples/${f}`, "utf8"), f);

describe("Indian statements", () => {
  it("parses an HDFC-style savings statement (Narration, Withdrawal Amt., Deposit Amt., dd/mm/yy)", () => {
    const r = load("hdfc-savings.csv");
    expect(r.transactions.length).toBeGreaterThan(50);
    const salary = r.transactions.find((t) => t.description.includes("SALARY"));
    expect(salary).toMatchObject({ amount: 85000 });
    expect(salary?.date).toMatch(/^2026-(0[6-9]|1[01])-01$/);
    const rent = r.transactions.find((t) => t.description.includes("RENT"));
    expect(rent?.amount).toBe(-18000);
    expect(r.transactions.every((t) => /^2026-(0[6-9]|1[01])-\d\d$/.test(t.date))).toBe(true);
  });

  it("parses an ICICI-style card statement with Dr / Cr amounts", () => {
    const r = load("icici-credit-card.csv");
    expect(r.transactions.length).toBeGreaterThan(150);
    expect(r.transactions.find((t) => t.description.startsWith("NETFLIX"))?.amount).toBe(-649);
    expect(r.transactions.find((t) => t.description.startsWith("PAYMENT RECEIVED"))!.amount).toBeGreaterThan(0);
  });

  it("reads ambiguous dates day-first, as Indian banks write them", () => {
    expect(detectDateOrder(["05/11/2026", "07/11/2026"])).toBe("DMY");
  });

  it("sorts most Indian merchants into real categories", () => {
    const all = [...load("hdfc-savings.csv").transactions, ...load("icici-credit-card.csv").transactions];
    const other = all.filter((t) => { const c = categorizeByRules(t.description, t.amount); return !c || c === "Other"; });
    expect(other.length / all.length).toBeLessThan(0.1);
    expect(categorizeByRules("UPI-BLINKIT GROFERS", -450)).toBe("Groceries");
    expect(categorizeByRules("SWIGGY BANGALORE", -320)).toBe("Food Delivery");
    expect(categorizeByRules("IRCTC RAIL TICKET", -2400)).toBe("Travel");
    expect(categorizeByRules("OLA CABS ANI TECHNOLOGIES", -260)).toBe("Transport");
  });

  it("formats rupees with Indian grouping", () => {
    expect(formatMoney(125000, "INR")).toBe("₹1,25,000");
  });
});
