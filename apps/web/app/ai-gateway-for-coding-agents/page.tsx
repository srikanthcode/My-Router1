import type { Metadata } from "next";
import { CategoryGuidePage } from "@/components/seo/CategoryGuidePage";
import { CATEGORY_GUIDES } from "@/lib/category-guides";
import { buildPageMetadata } from "@/lib/seo";

const guide = CATEGORY_GUIDES["ai-gateway-for-coding-agents"];
export const metadata: Metadata = buildPageMetadata({
  title: guide.h1,
  description: guide.subtitle,
  path: guide.path,
});
export default function Page() {
  return <CategoryGuidePage guide={guide} />;
}
