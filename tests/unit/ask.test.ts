import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerLocally, buildAskContext, cleanHistory, monthsInQuestion, validContext } from "@/lib/ask";
import { parseStatement } from "@/lib/csv";
import { applyRules } from "@/lib/pipeline";
import { ask } from "@/lib/ai.server";

const txns = ["hdfc-savings.csv", "icici-credit-card.csv"].flatMap((f) =>
  applyRules(parseStatement(readFileSync(`public/samples/${f}`, "utf8"), f).transactions).rows.map((r, i) => ({ ...r, id: `${f}${i}` })),
);
const ctx = buildAskContext(txns, "INR")!;

describe("Ask Moneytwin", () => {
  it("builds a compact, private context", () => {
    expect(validContext(ctx)).toBe(true);
    const json = JSON.stringify(ctx);
    expect(json).not.toMatch(/HDFC0001234|4000000/); // no IFSC or reference numbers
    expect(ctx.merchants.find((m) => m.name.startsWith("Swiggy"))!.count).toBe(31);
  });

  it("understands months in a question", () => {
    expect(monthsInQuestion("how much last month?", ctx)).toEqual(["2026-10"]);
    expect(monthsInQuestion("spend in October and November", ctx)).toEqual(["2026-10", "2026-11"]);
    expect(monthsInQuestion("total so far", ctx)).toHaveLength(6);
  });

  it("answers merchant, category and subscription questions without AI", () => {
    const swiggy = ctx.merchants.find((m) => m.name.startsWith("Swiggy"))!;
    expect(answerLocally("How much on Swiggy in October?", ctx)).toContain(
      new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(swiggy.byMonth["2026-10"]),
    );
    expect(answerLocally("food delivery last month", ctx)).toMatch(/on Food Delivery in October 2026/);
    expect(answerLocally("Which subscriptions should I cancel?", ctx)).toMatch(/Netflix/);
  });

  it("server falls back to the local answer when AI isn't allowed", async () => {
    const r = await ask("Spotify total so far", ctx, [], false);
    expect(r.mode).toBe("demo");
    expect(r.answer).toMatch(/Spotify/);
  });

  it("rejects empty or malformed contexts", () => {
    expect(validContext({ currency: "INR", months: [], totals: [], merchants: [], categories: {} })).toBe(false);
    expect(validContext({ ...ctx, months: ["Oct"] })).toBe(false);
    expect(validContext(null)).toBe(false);
  });

  it("cleans chat history", () => {
    expect(cleanHistory([{ role: "system", text: "x" }, { role: "user", text: "hi" }, 5])).toEqual([{ role: "user", text: "hi" }]);
  });
});
