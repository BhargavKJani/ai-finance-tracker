"use client";

import { BellRing, Repeat, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { formatMoney } from "@/lib/format";
import { findSubscriptions, subscriptionTotals, type Subscription } from "@/lib/subscriptions";
import type { Transaction } from "@/lib/types";
import { Badge, Panel } from "./primitives";

const KIND_LABEL: Record<Subscription["kind"], string> = {
  subscription: "Subscription",
  bill: "Bill",
  emi: "EMI",
  investment: "SIP",
  insurance: "Insurance",
};

const daysUntil = (iso: string) => Math.round((Date.parse(iso) - Date.now()) / 86_400_000);

/** Subscriptions, bills, EMIs and SIPs found on-device, with yearly cost and the next expected charge. */
export function Subscriptions({ transactions, currency }: { transactions: Transaction[]; currency: string }) {
  const subs = useMemo(() => findSubscriptions(transactions), [transactions]);
  const totals = useMemo(() => subscriptionTotals(subs), [subs]);
  const [tab, setTab] = useState<"subscription" | "all">("subscription");
  if (!subs.length) return null;
  const shown = tab === "all" ? subs : subs.filter((s) => s.kind === "subscription");
  const m = (n: number) => formatMoney(n, currency);

  return (
    <Panel
      testId="subscriptions"
      title={
        <span className="flex items-center gap-2">
          <Repeat className="h-4 w-4 text-pink-300" /> Subscriptions &amp; auto-debits
        </span>
      }
      subtitle="Found on your device from repeating charges. Nothing is uploaded."
      action={
        <div className="flex rounded-xl bg-white/5 p-1 text-xs">
          {(["subscription", "all"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} className={`rounded-lg px-2.5 py-1 ${tab === t ? "bg-white/15 text-white" : "text-slate-400"}`}>
              {t === "subscription" ? "Subscriptions" : "All recurring"}
            </button>
          ))}
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-pink-300/20 bg-pink-400/5 p-3">
          <p className="text-xs text-slate-400">Subscriptions a year</p>
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold text-pink-200" data-testid="subs-yearly">{m(totals.subscriptions * 12)}</p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
          <p className="text-xs text-slate-400">All recurring a month</p>
          <p className="font-[family-name:var(--font-display)] text-2xl font-semibold">{m(totals.monthly)}</p>
        </div>
      </div>
      <ul className="divide-y divide-white/5">
        {shown.map((s) => {
          const d = daysUntil(s.nextDate);
          return (
            <li key={s.name} className="flex items-center gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-white">{s.name}</p>
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                  <Badge tone={s.kind === "subscription" ? "violet" : "muted"}>{KIND_LABEL[s.kind]}</Badge>
                  {s.autoDebit && <Badge tone="amber">Auto-debit</Badge>}
                  {s.priceHike && (
                    <Badge tone="amber">
                      <TrendingUp className="h-3 w-3" /> +{m(s.priceHike)}
                    </Badge>
                  )}
                  <span>
                    <BellRing className="mr-0.5 inline h-3 w-3" />
                    {d < 0 && d >= -10 ? "due now" : d >= 0 && d <= 31 ? (d === 0 ? "next today" : `next in ${d} day${d === 1 ? "" : "s"}`) : `next ~${new Date(s.nextDate).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`}
                  </span>
                </p>
              </div>
              <div className="text-right">
                <p className="font-medium tabular-nums">{m(s.amount)}</p>
                <p className="text-xs text-slate-500">{s.cadence} · {m(s.yearlyCost)}/yr</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
