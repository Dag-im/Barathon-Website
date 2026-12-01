import { notFound } from "next/navigation";
import { ContactBody, contactMetadata } from "@/components/hubs/contact-body";
import type { SearchParams } from "@/lib/query-params";

/** Contact with a prefill query (subject, product, service, brand). Reached through the middleware rewrite only. */
export const metadata = contactMetadata;

export default async function FilteredContactPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  if (Object.keys(sp).length === 0) notFound();
  return <ContactBody sp={sp} />;
}
