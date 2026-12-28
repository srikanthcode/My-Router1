import Link from "next/link";
import type { Metadata } from "next";
import { PageHeader, PublicShell } from "@/components/PublicShell";
import { Breadcrumbs, CopyButton } from "@/components/ui";
import { buildPageMetadata, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Migrate from OpenRouter to ProRouter — Developer Migration Guide",
  description:
    "Step-by-step migration guide for switching OpenAI SDKs, Node/Python apps, OpenCode, and Claude Code from OpenRouter to ProRouter with INR UPI billing.",
  path: "/docs/migration/openrouter",
});

const beforeAfter = `# Before (OpenRouter)
client = OpenAI(
    base_url="https://openrouter.ai/api/v1",
    api_key=os.environ["OPENROUTER_API_KEY"],
)

# After (ProRouter)
client = OpenAI(
    base_url="https://www.prorouter.in/v1",
    api_key=os.environ["PROROUTER_API_KEY"],
)`;

export default function MigrateFromOpenRouterPage() {
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Docs", item: `${SITE_URL}/docs` },
      { "@type": "ListItem", position: 3, name: "OpenRouter Migration", item: `${SITE_URL}/docs/migration/openrouter` },
    ],
  };

  return (
    <PublicShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "Docs", href: "/docs" },
            { label: "OpenRouter Migration" },
          ]}
        />
      </div>

      <PageHeader
        eyebrow="Migration Guide"
        title="Migrating from OpenRouter to ProRouter"
        subtitle="Update your base URL, API key, and verify active model IDs in under five minutes."
      />

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 text-xs leading-relaxed text-mut">
        <section className="rounded-xl border border-line bg-panel p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-fg">1. Update base_url &amp; api_key</h2>
            <CopyButton value={beforeAfter} />
          </div>
          <pre className="overflow-x-auto rounded-lg border border-line bg-panel2 p-4 font-mono text-xs text-fg">
            {beforeAfter}
          </pre>
        </section>

        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-fg">2. Checklist Before Cutting Over Production</h2>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><strong className="text-fg">Model IDs:</strong> Confirm exact slugs from <code className="text-fg">GET https://www.prorouter.in/v1/models</code> rather than assuming identical provider prefixes.</li>
            <li><strong className="text-fg">Tool Calling &amp; Streaming:</strong> Verify capability flags per model on <Link href="/models" className="text-accent hover:underline">/models</Link> before enabling autonomous agent loops.</li>
            <li><strong className="text-fg">Rate Limits &amp; Budgets:</strong> Set per-key spending caps in your ProRouter dashboard; launch offer routes enforce fair-use safeguards (60 RPM, 8 concurrent streams).</li>
            <li><strong className="text-fg">Anthropic Bridge:</strong> For Claude Code CLI, point <code className="text-fg">ANTHROPIC_BASE_URL</code> to <code className="text-fg">https://www.prorouter.in</code>.</li>
            <li><strong className="text-fg">OpenRouter-Specific Headers:</strong> Optional headers like <code className="text-fg">HTTP-Referer</code> or <code className="text-fg">X-Title</code> are not required by ProRouter.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-line bg-panel2 p-4">
          <strong className="text-fg">Disclosure:</strong> ProRouter is operated by Aixphonic and is not affiliated with OpenRouter. Always test streaming, error handling, and response formats in staging before moving production traffic.
        </section>

        <div className="flex flex-wrap gap-2">
          <Link href="/alternatives/openrouter" className="rounded-lg border border-line bg-panel px-3 py-1.5 font-medium text-fg hover:text-accent">
            ← ProRouter vs OpenRouter
          </Link>
          <Link href="/docs" className="rounded-lg border border-line bg-panel px-3 py-1.5 font-medium text-fg hover:text-accent">
            Full API Docs →
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
