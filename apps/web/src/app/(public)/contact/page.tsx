import { ContactBody, contactMetadata } from "@/components/hubs/contact-body";

/** Contact page (static, cacheable). Prefilled links with a query string are served by /filtered/contact. */
export const revalidate = 600;

export const metadata = contactMetadata;

export default function ContactPage() {
  return <ContactBody sp={{}} />;
}
