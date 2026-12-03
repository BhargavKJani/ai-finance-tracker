import { merchantKey, merchantName } from "./merchant";
import type { Transaction } from "./types";

export type Cadence = "weekly" | "monthly" | "quarterly" | "yearly";

export interface Subscription {
  name: string;
  category: string;
  amount: number;
  cadence: Cadence;
  monthlyCost: number;
  yearlyCost: number;
  count: number;
  lastDate: string;
  nextDate: string;
  /** Pulled automatically (NACH/ECS/autopay/SI/EMI), so it keeps charging until cancelled. */
  autoDebit: boolean;
  /** Amount went up versus the earlier charges. */
  priceHike: number | null;
  kind: "subscription" | "bill" | "emi" | "investment" | "insurance";
}

const DAY = 86_400_000;
const AUTO = /\b(?:nach|ecs|ach|autopay|auto ?debit|si-|standing instruction|mandate|emi|sip)\b/i;
const CADENCES: { cadence: Cadence; days: number; tol: number; perMonth: number }[] = [
  { cadence: "weekly", days: 7, tol: 2, perMonth: 52 / 12 },
  { cadence: "monthly", days: 30.4, tol: 6, perMonth: 1 },
  { cadence: "quarterly", days: 91, tol: 12, perMonth: 1 / 3 },
  { cadence: "yearly", days: 365, tol: 25, perMonth: 1 / 12 },
];

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
function last0<T>(xs: T[]): T {
  return xs[xs.length - 1];
}
const r2 = (n: number) => Math.round(n * 100) / 100;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

function kindOf(desc: string, category: string): Subscription["kind"] {
  if (/\bemi\b|loan|finance/i.test(desc)) return "emi";
  if (/\bsip\b|mutual fund|\bmf\b|ppf|nps/i.test(desc)) return "investment";
  if (/insurance|\blic\b|policy/i.test(desc)) return "insurance";
  if (["Housing", "Utilities"].includes(category)) return "bill";
  return "subscription";
}

/**
 * Finds charges that repeat on a schedule: subscriptions (Netflix, Spotify), bills (rent, broadband),
 * EMIs, SIPs and insurance premiums. Everything runs on-device; nothing is uploaded.
 */
export function findSubscriptions(txns: Transaction[]): Subscription[] {
  const end = txns.reduce((m, t) => (t.date > m ? t.date : m), "");
  const groups = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.amount >= 0 || /cash withdrawal|\batm\b|credit card payment|cc autopay/i.test(t.description)) continue;
    // Transfers are skipped, except SIPs, EMIs and premiums, which are real monthly commitments.
    if (t.category === "Transfers" && !/\bsip\b|mutual fund|\bemi\b|premium|insurance/i.test(t.description)) continue;
    const k = merchantKey(t.description);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const out: Subscription[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const amounts = sorted.map((t) => -t.amount);
    const typical = median(amounts);
    // Subscriptions charge the exact same price (±3%); bills like broadband may vary (±25%). One price hike is allowed.
    const billLike = ["Housing", "Utilities"].includes(sorted[0].category) || /\bemi\b|\bsip\b|premium|insurance/i.test(sorted[0].description);
    const tol = billLike ? 0.25 : 0.03;
    if (amounts.filter((a) => Math.abs(a - typical) <= Math.max(1, typical * tol)).length < Math.max(2, amounts.length - 1)) continue;
    const times = sorted.map((t) => Date.parse(t.date));
    const gaps = times.slice(1).map((t, i) => (t - times[i]) / DAY);
    const gap = median(gaps);
    // Banks shift billing dates (weekends, retries), so "once in most months" also counts as monthly.
    const months = new Set(sorted.map((t) => t.date.slice(0, 7)));
    const [fy, fm] = sorted[0].date.split("-").map(Number);
    const [ly, lm] = last0(sorted).date.split("-").map(Number);
    const span = (ly - fy) * 12 + (lm - fm) + 1;
    const monthlyByCalendar = months.size >= 3 && sorted.length <= months.size * 1.25 && months.size >= span * 0.6;
    const c = monthlyByCalendar ? CADENCES[1] : CADENCES.find((x) => Math.abs(gap - x.days) <= x.tol);
    if (!c) continue;
    // Need ≥3 charges for weekly/monthly; quarterly/yearly can be spotted from 2.
    if (sorted.length < (c.days < 60 ? 3 : 2)) continue;
    // Several charges in one billing period means it's a habit (Swiggy), not a subscription.
    if (!monthlyByCalendar && gaps.filter((g) => g < c.days - c.tol).length > gaps.length / 3) continue;
    const last = sorted[sorted.length - 1];
    // Stopped: no charge for 1.5 billing periods before the statement ends.
    if ((Date.parse(end) - Date.parse(last.date)) / DAY > c.days * 1.5 + c.tol) continue;
    const latest = -last.amount;
    const earlier = median(amounts.slice(0, -1));
    const desc = sorted.map((t) => t.description).join(" ");
    out.push({
      name: merchantName(last.description),
      category: last.category,
      amount: r2(latest),
      cadence: c.cadence,
      monthlyCost: r2(latest * c.perMonth),
      yearlyCost: r2(latest * c.perMonth * 12),
      count: sorted.length,
      lastDate: last.date,
      nextDate: iso(times[times.length - 1] + c.days * DAY),
      autoDebit: AUTO.test(desc),
      priceHike: latest > earlier * 1.05 ? r2(latest - earlier) : null,
      kind: kindOf(desc, last.category),
    });
  }
  return out.sort((a, b) => b.monthlyCost - a.monthlyCost);
}

export function subscriptionTotals(subs: Subscription[]) {
  const pick = (k: Subscription["kind"][]) => subs.filter((s) => k.includes(s.kind));
  const sum = (xs: Subscription[]) => r2(xs.reduce((a, s) => a + s.monthlyCost, 0));
  return {
    monthly: sum(subs),
    yearly: r2(sum(subs) * 12),
    subscriptions: sum(pick(["subscription"])),
    commitments: sum(pick(["bill", "emi", "insurance", "investment"])),
  };
}
