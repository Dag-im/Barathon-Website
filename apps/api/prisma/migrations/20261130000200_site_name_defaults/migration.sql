-- The site name and SEO title template follow the source site ("Baraton Group Co.").
-- Only the untouched legacy defaults are rewritten; values an administrator changed are kept.
UPDATE "site_settings" SET "siteName" = 'Baraton Group Co.' WHERE "siteName" = 'Barathon Trading';
UPDATE "site_settings"
SET "seoDefaults" = jsonb_set(
  jsonb_set("seoDefaults", '{titleTemplate}', '"%s | Baraton Group Co."'::jsonb),
  '{defaultTitle}', '"Baraton Group Co."'::jsonb
)
WHERE "seoDefaults"->>'titleTemplate' = '%s | Barathon Trading';
