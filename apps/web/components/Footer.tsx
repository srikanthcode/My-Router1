import Link from "next/link";
import { Logo } from "./Logo";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Model Catalog", href: "/models" },
      { label: "Free AI Models", href: "/free-ai-models" },
      { label: "Providers", href: "/providers" },
      { label: "Pricing", href: "/pricing" },
      { label: "Pricing Calculator", href: "/pricing-calculator" },
      { label: "Playground", href: "/chat" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "API Documentation", href: "/docs" },
      { label: "Coding Models", href: "/coding-models" },
      { label: "Compare Models", href: "/compare" },
      { label: "Benchmarks", href: "/model-benchmarks" },
      { label: "System Status", href: "/status" },
      { label: "llms.txt", href: "/llms.txt" },
    ],
  },
  {
    title: "Compare & Guides",
    links: [
      { label: "AI API for India (INR/UPI)", href: "/ai-api-india" },
      { label: "AI Gateways", href: "/ai-gateways" },
      { label: "Free AI Router", href: "/free-ai-router" },
      { label: "Gateway Alternatives", href: "/alternatives" },
      { label: "ProRouter vs OpenRouter", href: "/compare/openrouter" },
      { label: "OpenRouter Migration", href: "/docs/migration/openrouter" },
      { label: "OpenCode Integration", href: "/integrations/opencode" },
      { label: "Model Rankings", href: "/rankings" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    title: "Company & Legal",
    links: [
      { label: "About ProRouter", href: "/about" },
      { label: "Contact & Support", href: "/contact" },
      { label: "Terms of Service", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Refund Policy", href: "/refund" },
      { label: "Security Practices", href: "/security" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-line bg-ink2">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-5">
        <div className="space-y-3 md:col-span-1">
          <Logo />
          <p className="text-[13px] leading-relaxed text-mut">
            Unified AI API gateway for developers. Access free and metered models with transparent INR and USD pricing.
          </p>
        </div>
        {columns.map((c) => (
          <div key={c.title}>
            <h4 className="mb-3 font-mono text-[11px] font-medium uppercase tracking-wider text-mut2">
              {c.title}
            </h4>
            <ul className="space-y-2">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-[13px] text-mut transition-colors duration-150 hover:text-fg">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line py-5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-[12px] text-mut2 sm:flex-row sm:px-6">
          <span>© {new Date().getFullYear()} ProRouter (prorouter.in). All rights reserved.</span>
          <span className="font-mono">OpenAI-compatible /v1 API · INR &amp; USD billing</span>
        </div>
      </div>
    </footer>
  );
}
