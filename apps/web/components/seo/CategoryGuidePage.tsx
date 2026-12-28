import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs, CopyButton } from "@/components/ui";
import { SITE_URL } from "@/lib/seo";

export interface CategoryGuideConfig {
  path: string;
  eyebrow: string;
  h1: string;
  subtitle: string;
  directAnswerTitle: string;
  directAnswer: string;
  highlights: Array<{ label: string; title: string; body: string }>;
  sections: Array<{ heading: string; paragraphs: string[] }>;
  codeTitle: string;
  codeSnippet: string;
  faqs: Array<{ q: string; a: string }>;
  relatedLinks: Array<{ label: string; href: string }>;
}

export function CategoryGuidePage({ guide }: { guide: CategoryGuideConfig }) {
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: guide.eyebrow, item: `${SITE_URL}${guide.path}` },
    ],
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: guide.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  const techArticleLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: guide.h1,
    description: guide.subtitle,
    url: `${SITE_URL}${guide.path}`,
    author: { "@type": "Organization", name: "Aixphonic", url: "https://www.aixphonic.com/" },
    publisher: { "@type": "Organization", name: "ProRouter", url: SITE_URL },
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(techArticleLd) }} />

      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: guide.h1 }]} />
      </div>

      <PageHeader
        eyebrow={guide.eyebrow}
        title={guide.h1}
        subtitle={guide.subtitle}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/signup"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-xs font-medium text-accent-ink hover:bg-accent2"
            >
              <span>Get API Key</span>
              <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/models"
              className="inline-flex h-9 items-center rounded-md border border-line bg-panel px-4 text-xs font-medium text-fg hover:bg-panel2"
            >
              Browse Models
            </Link>
          </div>
        }
      />

      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <section className="rounded-xl border border-accent/30 bg-panel p-5">
          <h2 className="text-sm font-semibold text-fg">{guide.directAnswerTitle}</h2>
          <p className="mt-2 text-xs leading-relaxed text-mut">{guide.directAnswer}</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-3">
          {guide.highlights.map((h) => (
            <div key={h.title} className="rounded-xl border border-line bg-panel p-5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-accent">{h.label}</div>
              <h3 className="mt-1.5 text-sm font-semibold text-fg flex items-center gap-1.5">
                <CheckCircle2 className="size-4 text-good shrink-0" />
                <span>{h.title}</span>
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-mut">{h.body}</p>
            </div>
          ))}
        </section>

        {guide.sections.map((sec) => (
          <section key={sec.heading} className="space-y-2">
            <h2 className="text-base font-semibold text-fg">{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} className="text-xs leading-relaxed text-mut">
                {p}
              </p>
            ))}
          </section>
        ))}

        <section className="rounded-xl border border-line bg-panel p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">{guide.codeTitle}</h2>
            <CopyButton value={guide.codeSnippet} />
          </div>
          <pre className="overflow-x-auto rounded-lg border border-line bg-panel2 p-4 font-mono text-xs text-fg">
            {guide.codeSnippet}
          </pre>
        </section>

        <section className="space-y-3">
          <h2 className="text-base font-semibold text-fg">Frequently Asked Questions</h2>
          <div className="grid gap-3">
            {guide.faqs.map((f) => (
              <div key={f.q} className="rounded-xl border border-line bg-panel p-4">
                <h3 className="text-xs font-semibold text-fg">{f.q}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-mut">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-sm font-semibold text-fg">Explore Related Guides</h2>
          <div className="flex flex-wrap gap-2">
            {guide.relatedLinks.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="rounded-lg border border-line bg-panel px-3 py-1.5 text-xs font-medium text-fg hover:border-accent/50 hover:text-accent"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </PublicShell>
  );
}
