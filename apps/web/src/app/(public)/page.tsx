import type { Metadata } from "next";
import { getPage, getSite } from "@/lib/api/public";
import { toMetadata } from "@/lib/seo/metadata";
import { contentText } from "@/lib/seo/text";
import { SectionRenderer } from "@/components/sections/section-renderer";
import { JsonLd } from "@/components/seo-jsonld";
import { localBusiness, seoJsonLd, videoObject } from "@/lib/seo/jsonld";
import { absoluteUrl } from "@/lib/seo/urls";
import type { BlockDto, VideoDto } from "@/lib/api/types";

/** The home title is the site name only (defect F4): no "Home |" prefix, and og:title and twitter:title match. */
export const revalidate = 600;

export async function generateMetadata(): Promise<Metadata> {
  const [page, site] = await Promise.all([getPage("home"), getSite()]);
  return toMetadata(page.seo, { title: site.siteName, fallbackDescription: site.tagline ?? contentText(page.blocks) });
}

/**
 * The hero h1 is the hero block's own heading, then the page hero title, then the site tagline. The page title "Home"
 * is never used as a headline (defect N16).
 */
function heroHeadline(blocks: BlockDto[], heroTitle: string | null, tagline: string | null, siteName: string): string {
  const hero = blocks.find((b) => b.type === "HERO_CAROUSEL");
  return hero?.title?.trim() || heroTitle?.trim() || tagline?.trim() || siteName;
}

export default async function HomePage() {
  const [page, site] = await Promise.all([getPage("home"), getSite()]);
  const headline = heroHeadline(page.blocks, page.heroTitle, site.tagline, site.siteName);
  const hasHero = page.blocks.some((b) => b.type === "HERO_CAROUSEL");
  const videoBlock = page.blocks.find((b): b is Extract<BlockDto, { type: "VIDEOS_GRID" }> => b.type === "VIDEOS_GRID");
  const home = absoluteUrl("/");
  const videoNodes = ((videoBlock?.videos ?? []) as VideoDto[]).map((v) => videoObject(v, home)).filter((n): n is Record<string, unknown> => Boolean(n));
  const offices = site.offices.filter((o) => o.lines.length);
  return (
    <>
      {hasHero ? null : <h1 className="sr-only">{headline}</h1>}
      <SectionRenderer blocks={page.blocks} headline={headline} subheadline={page.heroSubtitle} />
      <JsonLd data={[...seoJsonLd(page.seo.jsonLd), ...videoNodes, ...offices.map((o) => localBusiness(o, site))]} />
    </>
  );
}
