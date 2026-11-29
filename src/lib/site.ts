/** Public site details used for SEO, social previews, robots and the sitemap. */
export const SITE = {
  name: "Moneytwin",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://ai-finance-tracker-neon.vercel.app").replace(/\/$/, ""),
  tagline: "See where your money goes",
  description: "Upload your bank statement and see every UPI, card and EMI sorted, next month forecast and AI money tips. Transactions are stored on your device.",
  accent: "#22d3ee",
  accent2: "#8b5cf6",
  background: "#05060f",
  routes: ["/", "/dashboard", "/pricing"],
};

/** Legal and contact pages, hosted on Bhargav's site and shared by all his apps. */
export const LEGAL_LINKS = [
  { label: "Privacy", href: "https://bhargavkjani.github.io/BhargavKJani/privacy.html" },
  { label: "Terms", href: "https://bhargavkjani.github.io/BhargavKJani/terms.html" },
  { label: "Refunds", href: "https://bhargavkjani.github.io/BhargavKJani/refund.html" },
  { label: "Contact", href: "https://bhargavkjani.github.io/BhargavKJani/contact.html" },
];
