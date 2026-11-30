-- Publish workflow columns for resources that already expose publish, unpublish, archive and schedule.
-- Testimonials and FAQ groups had a status column but no publication or schedule timestamps, which made
-- every transition fail. Leader messages gain the same pair. Core values and timeline entries gain the
-- optimistic version counter used by admin writes.
ALTER TABLE "testimonials" ADD COLUMN "scheduledAt" TIMESTAMP(3);
ALTER TABLE "faq_groups" ADD COLUMN "publishedAt" TIMESTAMP(3), ADD COLUMN "scheduledAt" TIMESTAMP(3);
ALTER TABLE "leader_messages" ADD COLUMN "publishedAt" TIMESTAMP(3), ADD COLUMN "scheduledAt" TIMESTAMP(3);
ALTER TABLE "core_values" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1, ADD COLUMN "scheduledAt" TIMESTAMP(3);
ALTER TABLE "timeline_entries" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;

-- The footer credit is fixed in code ("Developed by Dagim Meseret", amendment A4). The stored value is dropped
-- so no old credit text can be rendered or edited.
ALTER TABLE "site_settings" DROP COLUMN "footerCredit";
