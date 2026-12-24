# Agent prompt — fix deee.in SEO (website/)

Copy everything below the line into a new agent chat.

---

You are implementing SEO fixes for the DOP Collect marketing site.

## Goal

Raise the site from “SEO-tagged brochure with invalid signals” to “honest, crawlable, one-URL-per-page English site.” Do not chase rankings with more keywords. Remove fake signals. Keep unique product copy.

## Source of truth

Read and follow `docs/audits/WEBSITE_SEO_AUDIT.md` (findings S1–S20). That audit is the spec. This prompt is the execution order and the constraints.

Live Search Console, production HTTP, and Core Web Vitals are out of scope unless you can verify them without guessing. If you cannot verify live deee.in, say so in the wrap-up.

## Scope

**In scope:** files under `website/` that ship: HTML, `sitemap.xml`, `robots.txt`, `vercel.json`, `manifest.webmanifest`, OG image references, and (only if needed) `.gitignore` / Vercel ignore so screenshots do not deploy.

**Out of scope:** Flutter app, `customer-app/`, backend, Chrome extension, rewriting homepage marketing copy, inventing a Hindi locale, inventing reviews, inventing a phone number, new blog/landing pages, minifying/redesigning CSS unless required for a listed fix.

Do not commit unless the user asks.

## Hard rules

1. One document per public URL. Keep root `about.html`, `contact.html`, `privacy.html`, `terms.html`. Delete the folder twins (`about/index.html`, `contact/index.html`, `privacy/index.html`, `terms/index.html`).
2. Do not add `hreflang="hi-IN"` or WebSite `inLanguage: "hi-IN"` until a real Hindi HTML URL exists. You are not creating Hindi pages in this pass.
3. Do not add `AggregateRating`, `reviewCount`, star widgets, or “4.9 / 420” anywhere.
4. Do not invent a WhatsApp/phone number. If the current number is still `+91 98765 43210` (dummy), **omit** `telephone` from JSON-LD. Leave visible `wa.me` links as they are unless the user gives a real number in the chat. Do not replace with another fake number.
5. FAQ JSON-LD must match the visible `#faq` accordion 1:1. Same questions, same answers. No extra APK question in schema if it is not on the page.
6. Do not create new ranking pages (`/lots`, `/mpkby`, etc.).
7. Do not expand `meta name="keywords"`. Prefer deleting it on pages you touch.
8. Do not move screenshots into git LFS or “optimize” 91 PNGs in place. Keep them out of the deploy root (gitignore / vercel ignore / move to a non-deploy folder). Do not delete them from disk unless the user says you can; prefer exclude-from-deploy.
9. Preserve visual design, section IDs used by nav (`#product`, `#khata-bahi`, etc.), and working JS (FAQ accordion, modals, calculator).
10. After HTML/JSON-LD edits, validate JSON-LD is parseable (`JSON.parse` on each `<script type="application/ld+json">` block).

## Suggested copy (use unless the user supplies better)

Home `<title>` (keep ≤60 characters):

```
DOP Agent Software for India Post | DOP Collect
```

Home meta description (keep ≤155 characters):

```
Offline Khata Bahi, ₹20,000 lot packing, and 0.8s captcha login for India Post, DOP, MPKBY and SAS agents. Sync with dopagent.indiapost.gov.in.
```

Match `og:title`, `og:description`, `twitter:title`, `twitter:description` to those (OG/Twitter may be slightly shorter, not longer).

Set `<html lang="en-IN">` on every remaining HTML page.

hreflang on each remaining page (example for home):

```html
<link rel="alternate" hreflang="en-IN" href="https://deee.in/">
<link rel="alternate" hreflang="x-default" href="https://deee.in/">
```

Same pattern for `/about`, `/contact`, `/privacy`, `/terms` with that page’s canonical URL. Never two languages on one URL.

## Execution order (do in this order, check off as you go)

### 1. S2 — Delete URL twins

Delete:

- `website/about/index.html`
- `website/contact/index.html`
- `website/privacy/index.html`
- `website/terms/index.html`

Leave empty dirs deleted if nothing else is in them. Confirm `website/about.html` (and the other three root HTML files) still have canonicals, OG, and JSON-LD.

### 2. S1 — Strip fake Hindi locale

On remaining HTML + `sitemap.xml`:

- Remove every `hreflang="hi-IN"`.
- Remove `og:locale:alternate` for `hi_IN`.
- Remove `hi-IN` from schema `inLanguage`.
- Set `html lang="en-IN"`.
- Keep `en-IN` + `x-default` only.

### 3. S3 — Remove fake ratings

In `website/index.html` SoftwareApplication JSON-LD, delete the entire `aggregateRating` object. Search the site for `4.9`, `ratingCount`, `reviewCount`, `aggregateRating` and remove leftovers in schema. Do not remove visible marketing claims in body copy unless they state a fake review count; if body copy says “4.9 from 420 reviews”, remove or rephrase that sentence too.

### 4. S4 — Stop shipping audit junk

- Add ignore rules so Vercel/`website` deploy does not publish `website/scratch/` or the audit/verify PNG dump in `website/*.png` (keep real assets: `og-image.png` if still used, `assets/`, favicon).
- Prefer `website/.gitignore` plus a Vercel `headers`/`ignore` approach. If `vercel.json` cannot ignore files, use a `.vercelignore` in `website/` (or repo root, matching how this site is deployed). Check existing deploy config before guessing.
- Do **not** `Disallow: /` or block `/assets/`.
- Optional robots.txt: `Disallow: /scratch/` only if that folder might still be reachable.

### 5. S5 — Home title + description

Apply the suggested title/description. Remove or leave unused `meta keywords` (delete on pages you edit). You may leave obsolete `geo.*` tags; do not spend time on them.

Also tighten about.html / contact.html titles if they are still >70 characters, without stuffing.

### 6. S6 — FAQ schema = visible FAQ

- Extract the 10 visible questions and answers from `#faq` in `index.html`.
- Replace FAQPage `mainEntity` so it is exactly those 10.
- If JSON-LD has an APK/download question not on the page, drop it from schema (do not add a new FAQ item to the page unless needed for 1:1 match — matching means schema follows the HTML, not the other way around).

### 7. S7 — OG image

- `website/og-image.png` is JPEG bytes with a `.png` name. Either rename to `.jpg` and update all OG/Twitter/sitemap image URLs, or re-export a real PNG at 1200×630. Prefer the smallest correct fix: if you cannot re-encode, change references to `og-image-opt.jpg` or a correctly named JPEG **only if that file is actually 1200×630-ish and looks like the share card**. Inspect before switching.
- Add `og:image:type`, `og:image:width`, `og:image:height`, `og:image:alt`, `twitter:image:alt`.
- Do not point `og:image` at webp.

### 8. S8 — Phone in schema

Remove `telephone` from Organization (and ContactPoint if present) while the number is `98765-43210`. Do not invent a replacement.

### 9. S9 — Breadcrumbs

On home, either delete BreadcrumbList or leave a single Home item at `https://deee.in/`. No `#product` or `#khata-bahi` crumb URLs.

On about/contact/privacy/terms, breadcrumbs may be Home → that page (real paths only).

### 10. S10 + S11 — Internal links (light)

- Footer: link `/contact` as a real page, not only `#contact`.
- Keep in-page `#contact` on home if the form stays there.
- Shrink `.footer-seo-directory` to a handful of links with distinct hrefs, or remove the “Popular Postal Agent Searches” pill cloud if it is all hash links to the same 2–3 sections. Do not add new pages.
- Confirm footer `#features` actually exists as an `id` on home; if not, point those links at `#product` or the real section id.

### 11. S13 — robots + sitemap cleanup

- Simplify `robots.txt` to `User-agent: *`, `Allow: /`, `Sitemap: https://deee.in/sitemap.xml`, plus any Disallow from step 4.
- Sitemap: remove hi-IN xhtml links. Update `lastmod` to the change date. You may drop `changefreq` and `priority` (Google ignores them). Keep the five URLs. Image entries only for real existing image URLs.

### 12. Skip unless cheap

- S12 fonts/immutable cache: skip unless a one-line vercel cache fix is obvious. Do not redesign fonts.
- S14 extra about copy: skip.
- P3 items: skip.

## Verification (required)

Run a small check (script or grep) and report:

| Check | Expected |
|---|---|
| `about/index.html` etc. | Gone |
| `hreflang="hi-IN"` in website/ | 0 hits |
| `aggregateRating` / `ratingCount` | 0 hits in website HTML |
| `html lang=` | `en-IN` on remaining pages |
| Home title length | ≤60 |
| Home description length | ≤155 |
| FAQ JSON-LD question names | Equal to visible FAQ question strings |
| JSON-LD parse | All blocks valid JSON |
| `telephone` in JSON-LD | Absent, or a number the user provided |
| Breadcrumb `item` URLs | No `#` fragments |
| Twin canonical conflict | Only one HTML file per /about /contact /privacy /terms |

If browser tools exist, open `/` and `/about` locally (static server) and confirm the page still renders. Do not claim production is fixed.

## Wrap-up format

```
### Done
- [list]

### Important
- [deploy ignore / anything the user must do]
- [phone still dummy in WhatsApp UI: yes/no]

### Not done
- [P2/P3 skipped]

### Test
- [what you grepped/parsed]
- [browser: yes/no]
```

Do not rewrite the audit markdown except to mark items fixed if the user asks. Do not add new SEO comments in HTML that say “Rank #1”.
