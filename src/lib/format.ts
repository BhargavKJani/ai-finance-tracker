export const CURRENCIES = ["INR", "USD", "EUR", "GBP", "AED", "CAD", "AUD"] as const;

/** Indian rupees use Indian digit grouping (₹1,25,000); other currencies use international grouping. */
export const localeFor = (currency: string) => (currency === "INR" ? "en-IN" : "en-US");

export function formatMoney(n: number, currency = "INR", opts: { decimals?: boolean; compact?: boolean } = {}): string {
  return new Intl.NumberFormat(localeFor(currency), {
    style: "currency",
    currency,
    notation: opts.compact ? "compact" : "standard",
    minimumFractionDigits: opts.decimals ? 2 : 0,
    maximumFractionDigits: opts.decimals ? 2 : opts.compact ? 1 : 0,
  }).format(n);
}

export const formatPct = (n: number) => `${n >= 0 ? "" : "-"}${Math.abs(Math.round(n * 100))}%`;
