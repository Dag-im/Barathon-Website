import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "@/lib/api/public";
import { ApiError } from "@/lib/api/errors";
import { listMetadata } from "@/lib/seo/list";
import { PageHeader } from "@/components/layout/page-header";
import { PostCard } from "@/components/news/post-card";
import { StatusEmpty } from "@/components/content/status-empty";

type Props = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tag } = await params;
  return listMetadata({ title: `News tagged ${tag.replace(/-/g, " ")}`, path: `/news/tag/${tag}` });
}

export default async function TagPage({ params }: Props) {
  const { tag } = await params;
  const data = await getPosts({ tag: tag.toLowerCase().slice(0, 60) }).catch((e: unknown) => {
    if (e instanceof ApiError && e.status >= 400 && e.status < 500) return null;
    throw e;
  });
  // A tag with no published news is not a page: answer with a real 404 (defect N1).
  if (!data || data.data.length === 0) notFound();
  return (
    <>
      <PageHeader eyebrow="News" title={`Tagged: ${tag.replace(/-/g, " ")}`} crumbs={[{ label: "News", href: "/news" }, { label: tag.replace(/-/g, " ") }]} />
      <section className="section-md bg-white"><div className="container-site">
        {data.data.length ? <ul className="grid gap-8 md:grid-cols-3">{data.data.map((p) => <li key={p.id}><PostCard post={p} /></li>)}</ul> : <StatusEmpty title="No news with this tag" />}
      </div></section>
    </>
  );
}
