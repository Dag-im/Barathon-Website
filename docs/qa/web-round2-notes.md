# Web round 2: results (apps/web)

Stack for this run: API on :4600 (own build from the landed source, memory storage, limits off; `db:migrate` reports no pending migrations). Web standalone on :3600 from the final production build (70 static pages, exit 0). Only own processes were started or stopped.

## E2E: `pnpm --filter web test:e2e` (against :3600 and :4600)
- Final run: **68 passed, 0 failed, 1 skipped** (log: scratchpad e2e-final2.log).
- Skipped: `admin-auth` "forced password change" (gated by E2E_ALLOW_PASSWORD_RESET=1, as designed; it changes the admin password).
- History of this round: run 1 48 passed / 20 failed; run 2 63 / 5; final 68 / 0. Failures were in the specs (role lookups hidden by the open dialog's aria-hidden, a regex that matched the required-field asterisk, an unhashed OG URL, JSON-LD @graph wrappers, a header-only robots check for 404s, an option matching the status filter). One real defect was found and fixed: the search palette re-filtered server results on the client (cmdk), which would hide any hit that does not contain the typed characters. Fixed with `shouldFilter={false}`.

## Curl checks (standalone :3600)
- 404 status: /products/x, /news/x, /products/category/x, /news/tag/x, /brands/x, /services/x, /zz-page. 200: /products, /news, /brands, /services, /about, /faq, /contact, /search, /products/furukawa-rock-drills.
- `/About/` -> 301 to `/about` in one hop; `/About` -> `/about`.
- OG: /opengraph-image 200 image/png 1200x630; /products/<slug>/opengraph-image-1yqe3g 200 image/png 1200x630 (URL taken from the product page's og:image).

## API re-verification (own API :4600)
- Settings footer PATCH with `footerCredit` -> 422 (credit fields rejected).
- FAQ group create then publish -> 200; testimonial create then publish -> 200; public /public/faqs lists the published group.
- Sitemap: product with `seo.noindex=true` is absent from /public/sitemap; after reverting it is present again.
- Not re-run: timeline publish/unpublish toggles `visible`, core-values reorder with `?group`, leader-messages isPrimary clearing, 409 VERSION_CONFLICT on a stale expectedVersion (the web handles 409 with a reload message; the API paths were not exercised in this pass).
- QA rows created in the dev DB by this check: one FAQ group "QA verify group", one testimonial "QA Tester". Left in place; remove from the admin if not wanted.

## Screenshots (1440 and 390), reviewed with Read
Saved to docs/qa/shots/web-round2/ (26 PNG files: pub-{1440,390}-*.png, admin-1440-*.png, admin-390-about.png).
Issues found in the review and fixed:
- 390 admin About: second tab row overlapped the "Page blocks" heading (cva height class won). Fixed with `!h-auto`; tabs now wrap cleanly.
- Admin About tabs: active state was a bare outline; given a navy underline.
- Product detail: "Questions?Call" had no space; split into spans.
- FAQ page: groups without questions showed bare headings; now hidden (empty state when none).
- Contact card: the navy panel was inset from the card edge; margins are now per breakpoint.
- Product page / list: placeholders render at 4:3 with the ring mark (checked at 1440 and 390).
Not fixed (outside apps/web or a content decision):
- Home hero h1 falls back to the site tagline ("Importer and distributor of rock drilling and construction machinery"), which wraps to five lines at 1440 and six at 390. It becomes shorter once the CMS sets the hero block title or the page hero title.
- At 390 the faint ring placeholder sits behind the first product-index rows. Decorative only; it disappears once the hero has an image.
- The seeded CEO message row shows "Primary: No" in the admin list (its public primary flag comes from the API data, not from the web). Check the seed data.

## Fixes in this round (apps/web)
- N1: list pages in route groups so loading.tsx no longer wraps dynamic routes; news tag with no live posts -> 404. Verified by curl.
- N3: typed /public/search normaliser, palette wrapped in an error boundary, server results not re-filtered (shouldFilter false), search page uses the same normaliser. Verified by 4 e2e specs (all pass).
- N4/D5/D7: empty slug omitted in the generic form, services, news and subsidiaries mappers. Verified by e2e create specs for category, brand, service and news (all pass) and API publish 200 for FAQ groups.
- N6: 422 field paths mapped inline; unmapped problems listed in the dialog; required markers; discard prompt. Verified by the subsidiary required-field e2e (pass).
- N10: query parameter validation; bad country/q/page/sort/slug render the list, not the error boundary. Verified by e2e list-params (pass).
- N12: About admin tabs (CEO message, timeline, mission, values) on /admin/leader-messages, /admin/timeline and /admin/core-values with group filter and reorder. Verified by admin-about e2e (pass) and API route/field check.
- N13/A4: fixed developer credit, no link; settings footer sends only footerBlurb and copyrightText. Verified by e2e and API 422 check.
- N14: embedded OG font; product pages reference their per-product OG route; list pages carry og/twitter images. Verified by curl (both routes PNG 1200x630).
- N15: footer "Our Products" renders the menu children. Verified by e2e.
- N16: headings 700/600 with Afacad Flux @font-face; label casing fixed; placeholders; tap targets 44px (footer links and logo, pause control). Verified by e2e (footer 44px and heading weight/family specs pass).
- N17: unread badge and mark-read on open (code; not separately e2e-tested).
- N18: contact prefill slugs verified (unknown product -> no chip); share copy with toast; mobile Filters sheet; /About/ one-hop redirect; unsaved-changes prompts; focus keyword field with live checks. Verified by e2e (chip, share, /About/, filters specs pass).
- N19: VideoObject uploadDate; home VideoObjects and LocalBusiness; AboutPage; one Organization per page; sitemap image entries; heading order (h2 cards on lists). Verified by e2e (AboutPage, single Organization, LocalBusiness specs pass).
- D12: contact robots index,follow and OG image set explicitly. Verified by e2e og-image specs.
- N21: no web change needed; dashboard reads counts.videos.published from the new API shape.

## Not verified / outside apps/web
- N2, N5 (API publish fixed; checked above), N7, N8 (sitemap noindex checked above), N11, N20, N22, N23: API or dependency items, not changed in apps/web.
- N20 dependency advisories: not touched (no dependency changes were allowed).
