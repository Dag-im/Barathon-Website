# Web round 2: progress notes (apps/web only)

Stack: API on :4600 (own build, memory storage, limits off), web standalone on :3600 (build from before the last two edits).

## Verified (standalone server, curl)
- Real 404 for /products/x, /news/x, /products/category/x, /news/tag/x, /brands/x, /services/x, unknown page slug. Lists and known detail routes return 200. (N1)
- /opengraph-image: 1200x630 PNG. (N14)
- /products/<slug>/opengraph-image-1yqe3g: 1200x630 PNG (Next hashes the metadata route name). (N14)
- API About routes exist (leader-messages, timeline, core-values). Real response fields: leader `photo`, `signature`; timeline `image`; core-values list accepts `group`. Update schemas accept all keys the web sends (incl. `visible`, `group`). (N12)
- API migration 20261201000000_publish_columns_about_versions is present and applied to the shared DB; sitemap builder filters noindex SEO rows (source present; not yet re-verified by a rebuilt API run).

## Changed, not yet verified by a build
- src/lib/seo/metadata.ts: no explicit og image when the API has none, so product pages reference their per-product OG route.
- src/middleware.ts: case and trailing-slash redirects use plain URL objects (NextURL kept the slash: /About/ gave /about/). Expected to make /About/ one hop to /about; not yet confirmed.

## Not done
- Web rebuild and restart of :3600 with the two edits above.
- Full e2e run (`pnpm --filter web test:e2e`, 69 specs): started against :3600, still running when this note was written. Partial results: admin-about 4/4 pass, admin-auth 3/4 pass with the 4th (forced password change) not yet reported. Log: scratchpad e2e-1.log.
- Screenshots at 1440 and 390 and design review against docs/plan/frontend-design.md.
- API rebuild after the other agent's work, and re-verification of publish (testimonials, FAQ groups), sitemap noindex and settings items.

## Items fixed in code in round 2 (typecheck clean; prior production build passed at exit 0)
N1, N3, N4/D5/D7, N6, N10, N12, N13/A4, N14, N15, N16, N17, N18, N19, D12.
Not in scope for web: N2, N5, N7, N8, N11, N20, N21, N22, N23.

## E2E run 1 (finished, against the build before the two edits above)
Failing specs (from /tmp/claude-0/-home-user-Barathon-Website/735282de-470a-5914-8100-6fd3defafa25/scratchpad/e2e-1.log):
- admin-forms: category, brand, service, news create without slug; FAQ group create then publish (timeouts of 1.0 min each).
- not-found: all six 404 checks (/products/x, /news/x, /products/category/x, /news/tag/x, /brands/x, /services/x). These return 404 with curl, so the spec's x-robots-tag assertion or the request context is the likely cause; needs checking.
- public-defects: footer 44px links; AboutPage + single Organization on /about; single Organization on brand page; LocalBusiness on home; per-product OG PNG (the hashed route is only referenced after the metadata.ts edit); real product chip; /About/ redirect (fixed in middleware, not yet rebuilt).
- search-palette: all three specs (palette results, malformed payload, boundary) and the 'mont' result list.
Not yet analysed: remaining results after test 69 (truncated in the monitor output).

## Round 2, final pass (status at handback)
- API: rebuilt from the landed source (exit 0); migrations report "No pending migrations"; own API restarted on :4600, /health/ready 200.
- Web: rebuild started against :4600 (build-web2.log in scratchpad); result not yet read. Own standalone server on :3600 was stopped for the rebuild and must be restarted after it passes.
- Code since the last build: core-values reorder now sends the group query (adminApi.reorder takes a query; ResourceScreen passes extraQuery). Dashboard already reads counts.videos.published, so N21 needs no web change. Settings footer already sends only footerBlurb and copyrightText.
- Not yet run in this pass: curl checks incl. /About/ one hop, sitemap noindex check, full e2e run (previous run: 47 passed, 21 failed), screenshots at 1440 and 390.
