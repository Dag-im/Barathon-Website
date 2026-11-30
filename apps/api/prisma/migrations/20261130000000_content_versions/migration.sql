-- Optimistic-concurrency version counter for resources that the shared CRUD layer updates.
ALTER TABLE "faq_groups" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "testimonials" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
