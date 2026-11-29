import { LegalLinks } from "./LegalLinks";
import { Logo } from "./Logo";

export function Footer() {
  return (
    <footer className="border-t border-white/5">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-[var(--color-muted)] sm:flex-row sm:px-6">
        <Logo />
        <p>Not financial advice. Transactions are stored on your device.</p>
        <LegalLinks />
      </div>
    </footer>
  );
}
