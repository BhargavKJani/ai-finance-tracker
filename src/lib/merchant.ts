/** Friendly merchant name from a bank narration ("UPI-JIO PREPAID RECHARGE" → "Jio Prepaid Recharge"). */
const PREFIX = /^(?:upi|neft|imps|rtgs|ach|nach|ecs|pos|atw|atm|sip|si|bil|bbps|mmt|vps|ipay)\s*(?:cr|dr|d|c)?\s*[-/:]\s*/i;
const NOISE = /\b(?:pvt|ltd|limited|private|india|inc|llc|technologies|innovative|retail|marketplace|systems|designs|e-retail)\b\.?/gi;

export function merchantName(description: string): string {
  let s = description.trim();
  for (let i = 0; i < 2; i++) s = s.replace(PREFIX, "");
  // UPI narrations: NAME-purpose-handle/IFSC → keep the first part, plus the purpose when it's short.
  const parts = s.split(/[-/*]/).map((p) => p.replace(/\b\d+\b/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  let name = parts[0] ?? s;
  if (parts[1] && /^[A-Z][A-Z .]{2,30}$/i.test(parts[1]) && !/\d/.test(parts[1]) && name.split(" ").length <= 2) name = `${name} ${parts[1]}`;
  name = name.replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g, "").replace(/[0-9#]{3,}/g, "").replace(NOISE, "").replace(/\.com\b/i, "");
  name = name.replace(/\s+/g, " ").trim() || description.trim();
  return name
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 40);
}

export const merchantKey = (description: string) => merchantName(description).toLowerCase();
