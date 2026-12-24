# deee.in marketing site — SEO audit

**Date:** 19 Oct 2026
**Scope:** Static files under `website/` (intended production origin `https://deee.in`)
**Method:** Source-code review of HTML, `sitemap.xml`, `robots.txt`, `vercel.json`, `manifest.webmanifest`, and asset files. No Search Console export, no live crawl of deee.in, no Core Web Vitals field data, no backlink data.
**Related canvas:** `website-seo-audit.canvas.tsx` (Cursor canvas beside chat). This markdown file is the durable copy in the repo.

**Overall score: 58 / 100**

Crawl basics are in place (canonicals, sitemap, robots, JSON-LD, one H1 per page). Rankings will be capped by invalid hreflang, duplicate HTML twins, unverified review schema, and a ~22 MB screenshot dump that ships if `website/` is the Vercel root.

---

## Scorecard

| Category | Score (0–100) | One-line verdict |
|---|---|---|
| On-page content | 74 | Real niche copy, ~3,600 words on home, one H1. Keyword stuffing around the edges. |
| Crawl / index | 72 | Canonical + sitemap + robots exist. Deploy junk and twins undermine it. |
| Open Graph / social | 62 | Present on primary pages. Wrong MIME on OG image. Missing on folder twins. |
| Titles & meta | 58 | Home title 97 chars, description 277 chars. Inner titles mixed. |
| Technical / CWV (lab from files) | 55 | Render-blocking 3 Google font families. Unhashed CSS/JS marked `immutable`. |
| Structured data | 45 | Rich graph, but AggregateRating + FAQ mismatch + dummy phone. |
| Duplicate URLs | 35 | Four `page.html` + `page/index.html` pairs with conflicting meta. |
| i18n / hreflang | 25 | `hi-IN` points at English URLs. No Hindi HTML. |

---

## Severity legend

| Tag | Meaning |
|---|---|
| **P0** | Wrong signal to Google that can suppress rich results, create duplicate index entries, or look like spam. Fix before treating this site as an SEO surface. |
| **P1** | High impact on snippets, social cards, or schema eligibility. |
| **P2** | Real improvement, not blocking. |
| **P3** | Polish. |

---

## Files in scope

| Path | Role |
|---|---|
| `website/index.html` | Home |
| `website/about.html` | About (primary) |
| `website/about/index.html` | About (thin twin) |
| `website/contact.html` | Contact (primary) |
| `website/contact/index.html` | Contact (thin twin) |
| `website/privacy.html` | Privacy (primary) |
| `website/privacy/index.html` | Privacy (thin twin) |
| `website/terms.html` | Terms (primary) |
| `website/terms/index.html` | Terms (thin twin) |
| `website/sitemap.xml` | URL list + fake hreflang + image sitemap |
| `website/robots.txt` | Crawl policy |
| `website/vercel.json` | `cleanUrls`, no trailing slash, cache + security headers |
| `website/manifest.webmanifest` | PWA metadata |
| `website/styles.css`, `website/script.js` | Unminified CSS (~96 KB) / JS (~61 KB) |
| `website/og-image.png` | Social image (actually JPEG) |
| `website/*.png` (91 files, ~22 MB) | Audit screenshots in deploy root |
| `website/scratch/` | Local verification scripts |

Public URLs claimed by the sitemap: `/`, `/about`, `/contact`, `/privacy`, `/terms`.

---

## What is already good

- Canonical URL on every HTML file, pointing at `https://deee.in/...` without trailing slash.
- `robots.txt` allows `/` and lists `Sitemap: https://deee.in/sitemap.xml`.
- Sitemap includes all five public URLs plus image entries on home / about / contact.
- `vercel.json`: `cleanUrls: true`, `trailingSlash: false`, HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- Home has a single H1: “Replace Your Paper Diary. India Post & DOP RD Collections on Your Phone.”
- Heading tree is real (H2 sections for ecosystem, Khata Bahi, features, how-it-works, AI, security, calculator, pricing, FAQ).
- All `<img>` tags have non-empty `alt`.
- Visible FAQ answers are long enough for FAQ rich results *if* JSON-LD matches them.
- Organization NAP (Pune address, `hello@deee.in`, LinkedIn `sameAs`) is in schema and footer.
- PWA manifest exists (`lang: en-IN`, `start_url: /`).
- `rel="noopener noreferrer"` on WhatsApp links.

---

## Page inventory

Character limits below are typical Google desktop snippet widths, not hard errors. Truncation starts around ~60 title characters and ~155 description characters.

| File | Title | Title chars | Description chars | OG / Twitter | JSON-LD | hreflang | `<html lang>` |
|---|---|---|---|---|---|---|---|
| `index.html` | DOP Agent Software \| India Post, Department of Posts (DOP) & IPPB RD Collection App \| DOP Collect | 97 | 277 | Yes | Yes | en-IN + hi-IN (same URL) | `en` |
| `about.html` | About DEEE Solutions \| Builders of DOP Collect for India Post & DOP Agents | 74 | 178 | Yes | Yes | en-IN + hi-IN (same URL) | `en` |
| `about/index.html` | About Us \| DEEE Solutions & DOP Collect | 39 | 147 | No | No | None | `en` |
| `contact.html` | Contact & Pilot Access \| DOP Collect for India Post & Department of Posts Agents | 80 | 186 | Yes | Yes | en-IN + hi-IN (same URL) | `en` |
| `contact/index.html` | Contact & Request Demo \| DOP Collect by DEEE Solutions | 54 | 150 | No | No | None | `en` |
| `privacy.html` | Privacy Policy \| DOP Collect by DEEE Solutions | 46 | 155 | Yes | Yes | en-IN + hi-IN (same URL) | `en` |
| `privacy/index.html` | (same title as primary) | 46 | 155 | No | No | None | `en` |
| `terms.html` | Terms of Use \| DOP Collect by DEEE Solutions | 44 | 103 | Yes | Yes | en-IN + hi-IN (same URL) | `en` |
| `terms/index.html` | (same title as primary) | 44 | 103 | No | No | None | `en` |

Home H1 is 72 characters. Home OG title is 88 characters.

Folder twins load `/styles.css?v=2.5.0`. Primary pages load `/styles.css?v=3.1.0`. If both ever 200, crawlers see two templates for one canonical.

---

# P0

## S1. Invalid `hi-IN` hreflang (no Hindi page)

**Where:** `index.html`, `about.html`, `contact.html`, `privacy.html`, `terms.html`, `sitemap.xml`

Every primary page and every sitemap `<url>` declares:

```html
<link rel="alternate" hreflang="en-IN" href="https://deee.in/...">
<link rel="alternate" hreflang="hi-IN" href="https://deee.in/...">
<link rel="alternate" hreflang="x-default" href="https://deee.in/...">
```

`en-IN` and `hi-IN` are the **same URL**. There is no Hindi HTML. `html lang` is `en`. WebSite schema still sets `"inLanguage": ["en-IN", "hi-IN"]`. `og:locale:alternate` is `hi_IN` on home.

Google’s hreflang rules: each language code must resolve to a page that is actually in that language. Duplicate URLs for two languages are ignored (best case) or treated as a quality issue (worse case). Hindi keyword fragments in English copy (`खाता बही`, `डाकघर एजेंट सॉफ्टवेयर`) do not make a Hindi locale.

**Fix**

1. Remove all `hreflang="hi-IN"` from HTML and sitemap until a real Hindi URL exists (`/hi/` or `hi.deee.in`).
2. Keep `en-IN` + `x-default` on the English URL.
3. Set `<html lang="en-IN">`.
4. Drop `hi-IN` from WebSite `inLanguage` and drop `og:locale:alternate` until Hindi ships.
5. When Hindi ships: unique URL, unique canonical, reciprocal hreflang, Hindi `lang`, Hindi title/description/H1/body.

---

## S2. Duplicate HTML twins for /about, /contact, /privacy, /terms

**Where:**

| URL | File A (full SEO) | File B (thin, no OG/JSON-LD) |
|---|---|---|
| `/about` | `about.html` | `about/index.html` |
| `/contact` | `contact.html` | `contact/index.html` |
| `/privacy` | `privacy.html` | `privacy/index.html` |
| `/terms` | `terms.html` | `terms/index.html` |

Both files set the same canonical. About and contact twins use **different titles and descriptions**. CSS cache-bust query differs (`v=3.1.0` vs `v=2.5.0`).

`vercel.json` has `cleanUrls: true` and `trailingSlash: false`. Typical outcomes:

- `/about` → `about.html`
- `/about/` → redirect to `/about` **or** `about/index.html`
- `/about/index.html` may still 200

Two documents, one canonical = title/description/snippet lottery. Google may also index the non-canonical file if it is discovered.

**Fix**

Keep one implementation per URL. Recommended: keep root `*.html` (they have OG + JSON-LD) and **delete** `about/index.html`, `contact/index.html`, `privacy/index.html`, `terms/index.html`.

After deploy, confirm:

- `https://deee.in/about` → 200, one HTML
- `https://deee.in/about/` → 308/301 to `/about`
- `https://deee.in/about.html` → 301 to `/about` (Vercel cleanUrls)
- `https://deee.in/about/index.html` → 404 or 301, not a second 200

---

## S3. Unverified `AggregateRating` 4.9 / 420

**Where:** `website/index.html` JSON-LD `SoftwareApplication`

```json
"aggregateRating": {
  "@type": "AggregateRating",
  "ratingValue": "4.9",
  "bestRating": "5",
  "worstRating": "1",
  "ratingCount": "420",
  "reviewCount": "420"
}
```

There is no review list, Play Store widget, or third-party rating on the page. Google’s review-snippet spam policy: self-serving or invented ratings can lose rich results and can trigger a manual or automated spam action.

**Fix**

Remove `aggregateRating` (and any `review` nodes) until ratings are real, public, and attributable (Play Store, a visible review block with names/dates, etc.). Do not keep “placeholder” stars in schema.

---

## S4. Audit screenshots and scratch scripts in the deploy root

**Where:** `website/*.png` (91 files, ~22.6 MB at audit time), `website/scratch/`

Examples: `audit_full_page_1440.png`, `verified_desktop_1440.png`, `mobile_nav_drawer.png`, `scratch/audit_all.js`.

`vercel.json` has no `ignore` / exclude. If the Vercel root is `website/`, these become public URLs. They are not in the sitemap, but Google can discover them via directory listing (if enabled), leftover links, or Search Console URL inspection. Image search can also pick them up.

`robots.txt` does not `Disallow` them. The `Googlebot-Image` group only `Allow`s `/assets/` and `/og-image.png`; with no `Disallow`, that group still allows everything else.

**Fix**

1. Move screenshots out of `website/` (or add them to `.gitignore` / Vercel ignore).
2. Do not deploy `scratch/`.
3. Optional belt-and-braces in `robots.txt`:

```
User-agent: *
Disallow: /scratch/
Disallow: /audit_
Disallow: /verify_
Disallow: /verified_
Disallow: /mobile_sec_
Disallow: /test_
```

Prefer not shipping the files at all. Robots is not access control.

---

# P1

## S5. Home title and meta description too long / stuffed

**Where:** `website/index.html` `<head>`

**Current title (97 chars):**

> DOP Agent Software | India Post, Department of Posts (DOP) & IPPB RD Collection App | DOP Collect

**Current description (277 chars):**

> The #1 DOP agent software for India Post, Department of Posts (DOP) & IPPB agents. Automate dopagent.indiapost.gov.in logins, 0.8s on-device captchas, ₹20,000 cash lot packing, MPKBY/SAS RD collections, and customer Khata Bahi with instant WhatsApp receipts. 100% offline-safe.

Problems:

- SERP will cut both. Unique terms after the fold of the title never show.
- “#1” is a superlative Google often treats as promotional.
- `meta name="keywords"` is ignored by Google; it only helps competitors see your list.
- `meta name="target"`, `geo.position`, `ICBM`, `distribution`, `rating` are 2000s tags. Harmless, not useful.

**Fix (example copy)**

Title (~58 chars):

> DOP Agent Software for India Post | DOP Collect

Description (~152 chars):

> Offline Khata Bahi, ₹20,000 lot packing, and 0.8s captcha login for India Post, DOP, MPKBY and SAS agents. Sync with dopagent.indiapost.gov.in.

Match `og:title` / `twitter:title` / `og:description` to the same strings (or slightly shorter OG variants). Delete `meta keywords` or leave it unused — do not expand it.

---

## S6. FAQ JSON-LD does not match visible FAQs

**Where:** `website/index.html` — `FAQPage` in JSON-LD vs `#faq` in the body

JSON-LD has 10 questions. The page has 10 questions. They are **not the same set**.

| Visible FAQ | In JSON-LD? |
|---|---|
| What is DOP Collect and how does it help India Post agents? | Yes |
| How does DOP Collect connect with … dopagent.indiapost.gov.in? | Yes |
| How does DOP Collect pack ₹20,000 cash lots … | Yes |
| Does DOP Collect support IPPB … | Yes |
| How does the 0.8s on-device ML captcha solver work … | Yes |
| Can MPKBY … use DOP Collect completely offline? | Yes |
| Is my customers' data safe and DPDP Act 2023 compliant? | **No** |
| How does DOP Collect prevent 6-month RD account freezes? | Yes |
| Can agents send automatic WhatsApp payment receipts … | Yes |
| What India Post small savings schemes are supported … | Yes |
| How can India Post agents download the DOP Collect Android APK … | **JSON-LD only (not on page)** |

Google FAQ rich-result rules: markup must match visible content. Extra or missing questions can void the enhancement.

**Fix**

Generate FAQ schema from the on-page list, 1:1. Either add the APK/download question to the HTML accordion, or remove it from JSON-LD and add the DPDP question to JSON-LD.

FAQ items should use a real heading or accessible button, not only a `<span>` inside a clickable div, if you want the text unambiguously in the DOM for crawlers (it is already in the HTML; keep it that way even if JS toggles `active`).

---

## S7. `og-image.png` is a JPEG; missing dimensions

**Where:** `website/og-image.png` (94,427 bytes). Magic bytes: `FF D8 FF E0` (JFIF).

Referenced as `https://deee.in/og-image.png` from OG and Twitter tags. No `og:image:width`, `og:image:height`, `og:image:type`, or `twitter:image:alt`. `og-image.webp` (51 KB) and `og-image-opt.jpg` exist and are unused.

Wrong extension vs MIME confuses some crawlers and social caches. Recommended size for `summary_large_image` is 1200×630 (or 1.91:1). Dimensions were not readable via PNG IHDR because the file is not a PNG.

**Fix**

1. Export a real 1200×630 PNG **or** JPEG and name it with the matching extension.
2. Add:

```html
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="DOP Collect — India Post agent software">
<meta name="twitter:image:alt" content="DOP Collect — India Post agent software">
```

3. Point Twitter/OG at one file. Optional: `og:image` webp is still poorly supported; keep JPEG/PNG as the OG URL.

---

## S8. Placeholder phone in Organization schema and CTAs

**Where:** JSON-LD `telephone: "+91-98765-43210"` in `index.html` and `contact.html`; WhatsApp links `https://wa.me/919876543210` across the site; footer “WhatsApp Support: +91 98765 43210”.

`98765 43210` is the textbook dummy Indian mobile. If it is not the production number:

- Knowledge Panel / NAP consistency is wrong.
- Users hit a dead WhatsApp.
- Schema is inaccurate (same class of issue as fake ratings).

**Fix**

Use the real support number everywhere (schema, `wa.me`, footer, forms placeholders if they imply a company number). If there is no public number yet, omit `telephone` from schema and keep email + form only.

---

## S9. BreadcrumbList uses hash URLs

**Where:** `website/index.html` BreadcrumbList

1. Home → `https://deee.in/`
2. DOP Agent Software → `https://deee.in/#product`
3. India Post RD Lot Maker & Khata Bahi → `https://deee.in/#khata-bahi`

Fragments are not crawlable documents. Google ignores or drops breadcrumb rich results that are not a real URL path.

**Fix**

Home only needs a single crumb (or omit BreadcrumbList on the homepage). Add nested breadcrumbs when you have real paths (`/about`, `/contact`). Do not breadcrumb `#` sections.

---

# P2

## S10. Keyword footer / hash-link directory

**Where:** `website/index.html` `.footer-seo-directory`

A “Popular Postal Agent Searches & Ecosystem Directory” of pills, all linking to `#dop-ecosystem`, `#features`, `#khata-bahi`, `#calculator`. Footer columns also send six different labels to `#features`.

This is a leftover doorway-page pattern. It does not create new indexable URLs. It can look like keyword stuffing.

**Fix**

Keep 4–6 honest internal links with unique destinations. If you want to rank for “ASLAAS-5” or “MPKBY”, write a real page (`/lots`, `/mpkby`) with unique title + H1 + copy, then link it.

---

## S11. Internal linking gaps

**Where:** `website/index.html` nav and footer

- Nav: `/about` is a real page. Contact is `#contact`, not `/contact`.
- Footer “Contact Founding Team” → `#contact`, not `/contact`.
- Footer links to `#features` but the hero section id is `#product`. Confirm `#features` exists; if not, those links go nowhere useful.
- Home does not prominently link `/contact` as its own URL even though the sitemap treats `/contact` as a key page.

**Fix**

Footer on every template: Home, About, Contact, Privacy, Terms. Use `/contact` for the contact page. Keep `#contact` only as an in-page jump on home if the form stays there.

---

## S12. Render-blocking fonts and heavy unhashed assets

**Where:** every primary HTML `<head>`

```html
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap">
<link rel="stylesheet" href="styles.css?v=3.1.0">
```

No `rel="preload"` for the LCP image. Logo PNG is 56 KB displayed at 32×32 (`assets/logo.webp` is 23 KB and already in `<picture>`). `assets/hero-mockup.png` is 531 KB and **not referenced** in `index.html`. CSS ~96 KB, JS ~61 KB, neither minified.

`vercel.json` caches `*.css` / `*.js` as `public, max-age=31536000, immutable` **without content hashes**. HTML uses `?v=3.1.0`. CDNs that ignore query strings can pin a stale file for a year.

**Fix**

1. Subset to one family, or self-host with `font-display: swap` and `preload` of the woff2 used above the fold.
2. Minify CSS/JS. Hash filenames (`styles.abc123.css`) if you keep `immutable`.
3. Delete unused `hero-mockup.png` from the deploy set.
4. Add `width`/`height` everywhere (already on the three home imgs).

This is CWV / ranking-adjacent, not a snippet bug.

---

## S13. `robots.txt` noise; sitemap freshness

**Where:** `website/robots.txt`, `website/sitemap.xml`

- Extra `User-agent: Googlebot|Bingbot|Slurp|DuckDuckBot|Baiduspider|YandexBot` groups that only `Allow: /` do nothing.
- `changefreq: daily` on a brochure home page is a lie; Google ignores changefreq anyway, but lastmod `2026-10-15` should move when you actually ship SEO fixes.
- `priority` is ignored by Google.

**Fix**

Keep a short robots file (`User-agent: *` / `Allow: /` / `Sitemap:`). Update `lastmod` only on real content changes. Drop `changefreq`/`priority` if you want a smaller sitemap.

---

## S14. Thin inner pages vs home

About / contact / privacy / terms are valid supporting URLs. They are short compared with home. That is OK for legal pages. About and contact could earn “DEEE Solutions Pune” and “DOP Collect demo” queries with more unique copy (team, registration, cities served, how the pilot works) instead of repeating home slogans.

Do **not** clone home keyword blocks onto those pages.

---

## S15. PWA icon / manifest nits (weak SEO, real install)

**Where:** `website/manifest.webmanifest`

- Icons: 256×256 PNG is correct for `assets/logo.png`.
- WebP icon uses `"purpose": "any maskable"` — a square logo without maskable padding will be cropped on Android.
- Not a ranking factor. Fix when you care about “Add to Home Screen”.

---

# P3

## S16. Home missing a `WebPage` node

Organization + WebSite exist. Inner pages use `AboutPage` / `WebPage`. Home could add a `WebPage` `@id` `https://deee.in/#webpage` linked to WebSite. Optional.

## S17. No `SearchAction`

Fine. There is no on-site search. Do not add a fake `potentialAction`.

## S18. Twitter `@deeesolutions`

`twitter:site` is set. If the account does not exist, remove the tag.

## S19. Favicon is SVG-only

`favicon.svg` is fine in Chromium. Add a 32×32 PNG fallback for older crawlers/browsers if you see missing icons in SERPs.

## S20. Skip link / `lang` mismatch

No skip-to-content link (a11y). `lang="en"` vs `en-IN` covered in S1.

---

## Structured data graph (home)

| Type | Status | Note |
|---|---|---|
| Organization | Keep | Name, logo, email, address, LinkedIn. Fix or drop telephone (S8). |
| WebSite | Keep | Remove `hi-IN` from `inLanguage` (S1). |
| SoftwareApplication | Keep, strip rating | Offers `price: 0` as free pilot is OK if the product is actually free to start. |
| FAQPage | Broken until S6 | Must equal visible FAQ. |
| BreadcrumbList | Drop or simplify | Hash URLs (S9). |
| HowTo | Keep if UI matches | Three steps for ₹20k lots / portal sync. Must stay visible on the page. |

Inner **primary** pages: AboutPage or WebPage + BreadcrumbList. Folder twins: none.

---

## Asset sizes (audit time)

| File | Bytes | Note |
|---|---|---|
| `og-image.png` | 94,427 | JPEG bytes, PNG name |
| `og-image.webp` | 51,544 | Unused |
| `og-image-opt.jpg` | 120,592 | Unused, larger than the “png” |
| `assets/logo.png` | 56,117 | 256×256, shown at 32×32 |
| `assets/logo.webp` | 23,250 | Used in `<picture>` |
| `assets/indiapost.png` | 24,269 | 240×138 |
| `assets/hero-mockup.png` | 531,348 | Unused |
| `styles.css` | 95,694 | Not minified |
| `script.js` | 61,339 | Not minified |
| 91 root `*.png` | ~22,659,679 | Do not deploy |

---

## Recommended order of work

1. **S2** — Delete folder twins. One file per URL.
2. **S1** — Remove `hi-IN` hreflang and Hindi `inLanguage` until Hindi HTML exists.
3. **S3** — Remove `AggregateRating`.
4. **S4** — Keep screenshots/`scratch` out of the Vercel root.
5. **S5 + S6** — Rewrite home title/description; sync FAQ schema to the accordion.
6. **S7 + S8 + S9** — Fix OG image MIME/dimensions, real phone or omit it, home breadcrumbs.
7. **S10–S13** — Footer links, `/contact` in the hub, fonts/cache, short robots.
8. **Later** — Real Hindi locale, extra ranking pages (`/lots`, `/mpkby`) if you want those queries, Play Store ratings wired into schema.

---

## Out of scope / not verified

- HTTP status and redirects on live `https://deee.in`
- Google Search Console coverage, indexed vs excluded, manual actions
- Core Web Vitals (CrUX / PSI field data)
- Whether `+91 98765 43210` is production
- Whether `@deeesolutions` exists
- Backlinks, domain rating, competitor SERPs
- Indexing of `customer-app/` or other hosts

Re-run this audit after P0/P1 land, then confirm with Search Console URL inspection on `/`, `/about`, `/contact`.
