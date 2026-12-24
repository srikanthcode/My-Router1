import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs } from "@/components/ui";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Contact & Developer Support | ProRouter",
  description:
    "Get support for ProRouter API keys, Razorpay INR/UPI payments, subscription plans, and enterprise inquiries.",
  path: "/contact",
});

export default function ContactPage() {
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Contact", item: `${SITE_URL}/contact` },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Contact" }]} />
      </div>

      <PageHeader
        eyebrow="Support"
        title="Contact ProRouter"
        subtitle="Support for developer integrations, Razorpay payment reconciliation, and custom capacity requests."
      />

      <div className="mx-auto max-w-4xl grid gap-4 px-4 py-10 sm:grid-cols-2 sm:px-6">
        <div className="rounded-lg border border-line bg-panel p-5">
          <h2 className="text-[15.5px] font-semibold text-fg">Billing &amp; Razorpay Payments</h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
            Check wallet transactions, payment statuses, and invoices directly in your dashboard or review our refund terms.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-[13px]">
            <Link href="/dashboard/transactions" className="font-medium text-accent hover:underline">
              Transaction History
            </Link>
            <Link href="/refund" className="font-medium text-accent hover:underline">
              Refund Policy
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-line bg-panel p-5">
          <h2 className="text-[15.5px] font-semibold text-fg">API Status &amp; Documentation</h2>
          <p className="mt-1.5 text-[13.5px] leading-relaxed text-mut">
            Monitor live service health, check provider routes, or view OpenAI and Anthropic SDK examples.
          </p>
          <div className="mt-4 flex flex-wrap gap-3 text-[13px]">
            <Link href="/status" className="font-medium text-accent hover:underline">
              System Status
            </Link>
            <Link href="/docs" className="font-medium text-accent hover:underline">
              API Docs
            </Link>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
