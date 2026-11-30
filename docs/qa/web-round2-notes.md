# Web round 2: progress notes (apps/web only)

Stack used for verification: API on :4600 (own build, memory storage, limits off), web standalone on :3600.

## Verified so far
- Dynamic public routes return real 404 on the standalone server (curl -I): /products/x, /news/x, /products/category/x, /news/tag/x, /brands/x, /services/x, unknown page slug. Lists and known detail routes return 200.
- Root OG route /opengraph-image returns a 1200x630 PNG from the standalone server.
- Product OG route: /products/<slug>/opengraph-image-1yqe3g (Next hashes the metadata route name) returns a 1200x630 PNG.
- Product pages now omit an explicit og:image when the API has none, so Next references the per-product route (fix in src/lib/seo/metadata.ts).
- API admin routes leader-messages, timeline, core-values exist. Real admin field names: leader `photo`, `signature`; timeline `image`; core-values list accepts `group`. Update schemas accept every key the web sends (including `visible` and `group`).

## Fixed in this round
- /About/ trailing-slash redirect: middleware now builds redirect targets with a plain URL (NextURL kept the slash). Verified after rebuild (see e2e results below).

## Open
- Full e2e run results recorded below once complete.
