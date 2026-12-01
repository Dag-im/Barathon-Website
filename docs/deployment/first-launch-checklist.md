# First-launch content checklist

Work through this list in the admin (https://your-domain/admin) before you share the link. Items marked *required* block a credible launch; the rest improve it.

The demo content is off on a VPS (`SEED_DEMO_CONTENT=false`), so the site starts with the legacy content only. Check each page; some sections may be empty or show placeholders.

## Content

- [ ] **Hero** (required): replace the headline, sub-headline and buttons on the home page.
- [ ] **Leader message** (required): the CEO's name, job title, photo, signature and message text (Leadership section, primary message).
- [ ] **Legal pages** (required): Privacy Policy and Terms of Service. The bootstrap creates the legal pages; check that their text is yours and that they are published and linked from the footer.
- [ ] **FAQ** (required): the FAQ page is empty at first. Add the real questions and publish the group.
- [ ] **Products, brands and services**: check names, descriptions, specifications, documents and product photos. Remove anything you do not sell.
- [ ] **Timeline and core values**: confirm the company history and the mission and values text.
- [ ] **News**: add at least one post, or hide the News section.
- [ ] **Testimonials**: add real quotes with permission, or hide the section.
- [ ] **Videos**: replace the demo YouTube links with your own (YouTube or upload). Check the poster images.

## Images

- [ ] **Logo** (required): header, footer, favicon and the Apple touch icon.
- [ ] **Default social image** (required): the image shown when the site is shared (Open Graph). Check it on https://www.opengraph.xyz/.
- [ ] **Hero image** and the **About page image**.
- [ ] **Brand logos** for the brands marquee.
- [ ] Image alt text on every uploaded image (accessibility and search).

## Contact and company details

- [ ] **Contact channels** (required): phone numbers, e-mail addresses and the contact-form settings. Phone and e-mail shown on the site come from here.
- [ ] **Offices** (required): addresses and opening hours. Check the map links.
- [ ] **Social links**: add only the accounts you use (the footer shows the enabled ones).
- [ ] **Subsidiaries**: names, descriptions and links.
- [ ] **Header call-to-action** and the navigation menus: labels and targets.

## Search engine and sharing

- [ ] **Site name and description** (required) in the site settings.
- [ ] **Page SEO titles and descriptions** for the home, about, products, services and contact pages.
- [ ] **Indexing** (required before launch): production sets `ENABLE_INDEXING=true`. Check that `https://your-domain/robots.txt` allows crawling and the sitemap at `/sitemap.xml` lists the pages you want.
- [ ] Submit the sitemap in Google Search Console and Bing Webmaster Tools (requires your own accounts; these are not created by the site).

## Analytics (optional)

- [ ] Google Analytics 4 or Google Tag Manager identifiers, if you want them (ask the developer where the site reads them). Check the consent wording on the legal pages if you use them.

## Admin account

- [ ] The administrator password is your own (not the generated one).
- [ ] A second administrator exists if others will edit content (`admin:create`, see vps.md).
- [ ] The forgot-password reset value is stored only in `.env.production` and your backup.

## Technical checks before launch

- [ ] `https://your-domain/` loads with the padlock; `http://` redirects to `https://`; `www` redirects to the apex.
- [ ] Contact form: send a test message, check it appears in the admin Messages inbox (no e-mail is sent by design).
- [ ] A test upload in the media library works, and an image from `/media/...` loads on the site.
- [ ] A video plays (YouTube facade and any uploaded video).
- [ ] Search finds a product; a product page shows its structured data (use https://search.google.com/test/rich-results).
- [ ] The 404 page works on a random URL.
- [ ] Mobile: check the home page and one product page on a phone.
- [ ] `sh scripts/healthcheck.sh` reports every service healthy.
- [ ] A backup was taken (`sh scripts/backup.sh`) and copied off the server.
