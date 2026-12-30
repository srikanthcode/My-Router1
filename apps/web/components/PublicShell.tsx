import type { ReactNode } from "react";
import Link from "next/link";
import { Footer } from "./Footer";
import { PublicNav } from "./PublicNav";

const NEW_YEAR_OFFER_END_MS = Date.parse("2027-01-07T18:29:59.000Z");

/**
 * Shared chrome for public pages: single compact announcement bar, navigation, main content, and footer.
 */
export function PublicShell({ children }: { children: ReactNode }) {
  const showAnnouncement = Date.now() <= NEW_YEAR_OFFER_END_MS;
  return (
    <div className="flex min-h-screen flex-col bg-ink text-fg">
      {showAnnouncement && (
        <div className="border-b border-good/25 bg-good/10 px-4 py-1.5 text-center text-[12px] text-fg">
          <span className="font-semibold text-good">New Year Offer (Dec 31 – Jan 7):</span>{" "}
          3 models with unlimited free usage —{" "}
          <Link href="/free-ai-models" className="font-medium text-accent hover:underline">
            Explore free models →
          </Link>
        </div>
      )}
      <PublicNav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}

/** Compact, consistent page header for public directory, pricing, and docs pages. */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="border-b border-line bg-ink2">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            {eyebrow && (
              <div className="mb-2 font-mono text-[12px] font-medium uppercase tracking-wider text-accent">
                {eyebrow}
              </div>
            )}
            <h1 className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">{title}</h1>
            {subtitle && <p className="mt-2 max-w-2xl text-[14.5px] leading-relaxed text-mut">{subtitle}</p>}
          </div>
          {actions && <div className="shrink-0">{actions}</div>}
        </div>
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  );
}
