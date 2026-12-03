import { categoryByMonth, isSpending, monthLabel, monthlyTotals } from "./analytics";
import { EXPENSE_CATEGORY_NAMES } from "./categories";
import { merchantName } from "./merchant";
import { findSubscriptions } from "./subscriptions";
import type { Transaction } from "./types";

/**
 * What "Ask Moneytwin" sends to Claude: monthly totals per category and per merchant.
 * Never raw rows, account numbers, UPI handles or balances.
 */
export interface AskContext {
  currency: string;
  months: string[];
  totals: { month: string; income: number; spent: number }[];
  categories: Record<string, Record<string, number>>;
  merchants: { name: string; category: string; total: number; count: number; byMonth: Record<string, number> }[];
  subscriptions: { name: string; amount: number; cadence: string; kind: string }[];
}

export interface ChatTurn {
  role: "user" | "assistant";
  text: string;
}

const r = (n: number) => Math.round(n);

export function buildAskContext(txns: Transaction[], currency = "INR", maxMerchants = 60): AskContext | null {
  if (!txns.length) return null;
  const totals = monthlyTotals(txns).map((t) => ({ month: t.month, income: r(t.income), spent: r(t.expenses) }));
  const cats = categoryByMonth(txns);
  const categories: AskContext["categories"] = {};
  for (const [m, row] of Object.entries(cats)) categories[m] = Object.fromEntries(Object.entries(row).map(([k, v]) => [k, r(v)]));

  const merchants = new Map<string, AskContext["merchants"][number]>();
  for (const t of txns) {
    if (!isSpending(t)) continue;
    const name = merchantName(t.description);
    const m = merchants.get(name) ?? { name, category: t.category, total: 0, count: 0, byMonth: {} };
    const month = t.date.slice(0, 7);
    m.total += -t.amount;
    m.count += 1;
    m.byMonth[month] = (m.byMonth[month] ?? 0) + -t.amount;
    merchants.set(name, m);
  }
  const top = [...merchants.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, maxMerchants)
    .map((m) => ({ ...m, total: r(m.total), byMonth: Object.fromEntries(Object.entries(m.byMonth).map(([k, v]) => [k, r(v)])) }));

  return {
    currency,
    months: totals.map((t) => t.month),
    totals,
    categories,
    merchants: top,
    subscriptions: findSubscriptions(txns).map((s) => ({ name: s.name, amount: s.amount, cadence: s.cadence, kind: s.kind })),
  };
}

export const SUGGESTED_QUESTIONS = [
  "How much did I spend on food delivery last month?",
  "Where can I save ₹5,000 a month?",
  "Which subscriptions should I cancel?",
  "Compare my spending this month vs last month",
];

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Which months a question is about (defaults to the latest month). */
export function monthsInQuestion(q: string, ctx: AskContext): string[] {
  const s = q.toLowerCase();
  const latest = ctx.months[ctx.months.length - 1];
  if (/\b(last|previous) month\b/.test(s)) return ctx.months.length > 1 ? [ctx.months[ctx.months.length - 2]] : [latest];
  if (/\b(this|current) month\b/.test(s)) return [latest];
  const named = ctx.months.filter((m) => {
    const name = MONTHS[Number(m.slice(5, 7)) - 1];
    return new RegExp(`\\b${name}[a-z]*\\b`).test(s);
  });
  if (named.length) return named;
  if (/\b(total|overall|all|ever|so far|six months|6 months|average|per month|every month)\b/.test(s)) return ctx.months;
  return [latest];
}

function fmt(n: number, currency: string) {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n);
}

const CAT_WORDS: Record<string, string[]> = {
  "Food Delivery": ["food delivery", "swiggy", "zomato", "food order", "ordering food"],
  Dining: ["dining", "restaurant", "eating out", "cafe"],
  Groceries: ["grocer", "blinkit", "zepto", "bigbasket", "dmart"],
  Transport: ["transport", "travel to work", "cab", "uber", "ola", "rapido", "fuel", "petrol"],
  Shopping: ["shopping", "amazon", "myntra", "clothes"],
  Subscriptions: ["subscription", "ott", "streaming"],
};

/** Deterministic answers for demo mode: totals for a merchant or category in a month, or an overview. */
export function answerLocally(question: string, ctx: AskContext): string {
  const q = question.toLowerCase();
  const c = ctx.currency;
  const months = monthsInQuestion(question, ctx);
  const label = months.length === ctx.months.length && months.length > 1 ? `over ${months.length} months` : `in ${months.map((m) => monthLabel(m, "long")).join(" and ")}`;

  if (/subscri|cancel/.test(q)) {
    const subs = ctx.subscriptions.filter((s) => s.kind === "subscription");
    if (!subs.length) return "I didn't find any subscriptions that repeat every month.";
    const total = subs.reduce((a, s) => a + s.amount, 0);
    return `You have ${subs.length} subscriptions costing about ${fmt(total, c)} a month (${fmt(total * 12, c)} a year): ${subs.map((s) => `${s.name} ${fmt(s.amount, c)}`).join(", ")}. Cancel the ones you haven't used this month.`;
  }

  const merchant = ctx.merchants.find((m) => m.name.toLowerCase().split(" ").some((w) => w.length > 2 && new RegExp(`\\b${w.replace(/[^a-z0-9]/g, "")}\\b`).test(q)));
  if (merchant) {
    const sum = months.reduce((a, m) => a + (merchant.byMonth[m] ?? 0), 0);
    return `You spent ${fmt(sum, c)} at ${merchant.name} ${label}. Across all ${ctx.months.length} months it's ${fmt(merchant.total, c)} over ${merchant.count} payments.`;
  }

  const cat =
    Object.entries(CAT_WORDS).find(([, words]) => words.some((w) => q.includes(w)))?.[0] ??
    EXPENSE_CATEGORY_NAMES.find((name) => q.includes(name.toLowerCase()));
  if (cat) {
    const sum = months.reduce((a, m) => a + (ctx.categories[m]?.[cat] ?? 0), 0);
    return `You spent ${fmt(sum, c)} on ${cat} ${label}.`;
  }

  if (/compare|vs|versus|change/.test(q) && ctx.totals.length > 1) {
    const [a, b] = ctx.totals.slice(-2);
    const diff = b.spent - a.spent;
    return `You spent ${fmt(b.spent, c)} in ${monthLabel(b.month, "long")}, ${diff >= 0 ? "up" : "down"} ${fmt(Math.abs(diff), c)} from ${fmt(a.spent, c)} in ${monthLabel(a.month, "long")}.`;
  }

  const sel = ctx.totals.filter((t) => months.includes(t.month));
  const spent = sel.reduce((a, t) => a + t.spent, 0);
  const income = sel.reduce((a, t) => a + t.income, 0);
  const latest = months[months.length - 1];
  const top = Object.entries(ctx.categories[latest] ?? {})
    .sort((x, y) => y[1] - x[1])
    .slice(0, 3)
    .map(([k, v]) => `${k} ${fmt(v, c)}`);
  return `You earned ${fmt(income, c)} and spent ${fmt(spent, c)} ${label}. Top spending in ${monthLabel(latest, "long")}: ${top.join(", ")}. Sign in for answers from Claude to any question.`;
}

export function cleanHistory(raw: unknown): ChatTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((t): t is ChatTurn => !!t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
    .slice(-6)
    .map((t) => ({ role: t.role, text: t.text.slice(0, 1500) }));
}

/** Server-side guard: shape and size limits for a context sent by the browser. */
export function validContext(raw: unknown): raw is AskContext {
  const c = raw as AskContext;
  return (
    !!c &&
    typeof c.currency === "string" &&
    Array.isArray(c.months) &&
    c.months.length > 0 &&
    c.months.length <= 60 &&
    c.months.every((m) => typeof m === "string" && /^\d{4}-\d{2}$/.test(m)) &&
    Array.isArray(c.totals) &&
    Array.isArray(c.subscriptions ?? []) &&
    Array.isArray(c.merchants) &&
    c.merchants.length <= 80 &&
    typeof c.categories === "object" &&
    JSON.stringify(c).length < 60_000
  );
}
