# deee.in: SEO, visibility and UX audit (persona run)

**Date:** 23 Nov 2026
**Scope:** `website/` served locally (`serve.py`, port 4242), checked on mobile (390px) and desktop (1440px) using headless Chrome. Market check with web search.
**Follows:** [WEBSITE_SEO_AUDIT.md](WEBSITE_SEO_AUDIT.md) (19 Oct). Most of its P0 items are fixed: the duplicate page copies and the fake `hi-IN` hreflang are gone, and `lang` is now `en-IN`.
**Not covered:** Search Console data, live Core Web Vitals and backlinks. The site was not live-crawled.

---

## 1. Blockers (fix before any marketing push)

| # | Issue | Where | Status |
|---|---|---|---|
| B1 | **Every WhatsApp button goes to `+91 98765 43210`, a placeholder number.** The main hero button, the contact card, the footer and the About and Contact pages all lead nowhere. | `index.html`, `about.html`, `contact.html` (10 places) | **Open: needs the real number** |
| B2 | `.vercelignore` had `*.png`, which also excluded `assets/logo.png` and `assets/indiapost.png`. The live site would show a broken logo, favicon/touch icon and schema logo. | `website/.vercelignore` | **Fixed**: now `/*.png` (root screenshots only) |
| B3 | **Testimonial from "Sanjay Gaikwad, Lohegaon Branch"**: the same name is the placeholder in the demo form. If this person is not a real, consenting user, it is a fake review under the CCPA guidelines (2022) and Google's review policies. | `index.html` traction section | **Open: confirm it is real or remove it** |
| B4 | **Unverified claims**: "₹15.4 Cr+ collections reconciled", "99.4% accuracy", "0 Errors", "Postal Rule 1982 compliant", "₹20,000 per lot (max 50 accounts)". I could not find a public "Postal Rule 1982" or a ₹20,000-per-schedule rule. Agents know their rules, so one wrong rule name costs trust with exactly the audience you want. | Hero stats, trust strip, FAQ, schema | **Open: give the source circular/SB order, or soften the wording** |

---

## 2. Market and visibility

**Who searches:** MPKBY (RD) and SAS agents, most aged 35 to 60, mostly in Hindi, Marathi or Hinglish, on budget Android phones. They look for apps **on the Play Store first**, then Google.

**Competitors found:**

| Product | Channel | Signal |
|---|---|---|
| "Dop Agent Software RD MPKBY" (`com.dopagent.collection`) | Play Store | About 89k installs, 2.8★ from about 1.6k ratings. **It already owns the exact phrase "DOP Agent Software".** |
| SmartPost – RD Agent Software (`com.qunevolent.smartpost`) | Play Store | Small |
| POAS Post Office Agent Software | CD/desktop, sold on Flipkart | Older desktop tool |

**What this means:**
1. **Your biggest visibility gap is the Play Store, not the website.** Right now the only way to install is "WhatsApp us for the APK". A competitor with 89k installs and a 2.8★ rating means there is demand and the incumbent leaves users unhappy. A Play Store listing is the main channel. The website should support it: put a "Get it on Google Play" badge in the hero and use `SoftwareApplication.installUrl` in the schema.
2. **Don't fight for "DOP Agent Software" as your brand phrase.** The competitor's app is literally named that. Lean on "RD agent app", "MPKBY agent app" and "DOP Collect". The home title was changed to match (see §4).
3. **Content gap = ranking opportunity.** Agents search for "how to" answers about the portal, and today blogs and spammy aggregator sites rank for them. Each page below helps agents and links naturally to the app:
   - DOP agent portal login and common errors (captcha, session expired)
   - How to make an RD bulk list / schedule on the agent portal
   - ASLAAS number: what it is and how to update it (bulk lists fail without it, per SB Order 32/2021)
   - Mobile number linking: RD bulk lists cannot include unlinked accounts (rule from 1 Aug 2024)
   - RD default fee, rebate on advance deposits, and when an account is discontinued
   - Post office RD calculator page (the calculator already exists: give it its own URL)
4. **Language:** add a Hindi version (`/hi/`) and, since the pilot is in Maharashtra, a Marathi version later. Use real translated pages with reciprocal hreflang, not Hindi keywords sprinkled into English.
5. **Local trust signals:** a Google Business Profile for DEEE Solutions (Pune), a real LinkedIn page (`sameAs` links to one; check it exists), and one short demo video on YouTube, which agents watch.

---

## 3. Technical SEO

| Item | State | Note |
|---|---|---|
| Canonical, robots, sitemap | OK | |
| One H1 per page, logical H2/H3 tree | OK | |
| `hreflang` | OK | Only en-IN plus x-default now |
| JSON-LD | Mostly OK | FAQ schema matches visible FAQ. Remove `0.8s`/`99.4%` from `featureList` if unverified (B4) |
| Footer "Popular searches" keyword cloud | **Removed** | 13 keyword links all pointing to `#anchors` is a keyword-stuffing pattern, and to a human it reads as clutter |
| Fonts | P2 | 3 Google font families, 15 weights, render-blocking. Trim to the weights actually used, or self-host 2 families |
| Images | P2 | `og-image.png` is 504 KB (a 51 KB `og-image.webp` exists, but PNG/JPG is safer for WhatsApp previews, so use `og-image-opt.jpg`, 120 KB). `assets/newlogo.png` (1 MB) and `hero-mockup.png` (531 KB) are unused, so delete or ignore them |
| Page length | P2 | Mobile home page is **about 26,000px tall (about 30 phone screens)**. Content near the bottom (pricing, FAQ, contact) is rarely reached. See §5 |
| CSS cache | Fixed | `styles.css?v=3.2.0` on all pages, so returning visitors get the new styles |
| `sitemap.xml` | P3 | `changefreq daily` on home is unrealistic. Update `lastmod` on deploy |

---

## 4. Changes made in this pass

**Files:** `website/index.html`, `website/styles.css`, `website/*.html` (CSS version bump), `website/.vercelignore`.
**Backup of originals:** taken before editing, in the session scratchpad (temporary). `website/` is untracked in git, so commit soon.

SEO:
- Title: `DOP Agent App for India Post RD & MPKBY Agents | DOP Collect` (60 chars). Same for og and twitter titles.
- Meta description rewritten in plain words (157 chars).
- Removed the "#1 companion app" and "#1 portfolio management" claims (unprovable superlatives).
- Removed the footer keyword cloud.

Readability (CSS layer at the end of `styles.css`, labelled `READABILITY LAYER`):
- Paragraph text 17px (was 13 to 14px on mobile), line-height 1.7, lead paragraphs capped at 62 characters per line.
- Faint grey text darkened from `#7C8794` (3.6:1, fails WCAG AA) to `#5B6672` (about 5.6:1).
- Badge and label floor of 12 to 13px.
- Testimonial no longer in long italics.
- Buttons, FAQ questions, nav links and scheme buttons have at least 44px tap height.
- `prefers-reduced-motion` respected.
- Measured on mobile: text elements under 12px dropped from **136 to 26** (the rest are inside the phone mockup on purpose), and undersized tap targets dropped from **81 to 50**.

Plain-language copy (jargon removed from visible text; the schema keeps the technical terms):
- Hero: "Made for MPKBY and SAS agents of India Post. Bring all your accounts from the DOP agent portal in one tap, see who is due this fortnight, catch accounts before they miss 6 months, and make your ₹20,000 deposit lists without a calculator."
- Hero chips: "1-Tap Portal Sync / No typing captcha or password", "Freeze Alerts / Warns before 6 missed months", "Works Without Internet".
- Replaced in the visible copy: "quantized neural ML", "Keystore", "SQLCipher", "AES-256 SQLite", "47-Page Scrape", "Zero-PII pipeline", "intent engine reasons over anonymized numerical schema parameters", "re-hydrates", "Mapped 1:1 against the actual Flutter handset app", "fleet-wide paywalls" and "data sovereignty", each with an everyday sentence.

---

## 5. Persona run: Sunita, 42, MPKBY agent, Haveli taluka

*Uses a ₹12k Android phone with the font size turned up. She has used the DOP agent portal for 8 years, reads English slowly, and thinks in Marathi or Hindi. A colleague forwarded the link on WhatsApp.*

| Step | What she does | Before this pass | Now / still to do |
|---|---|---|---|
| 1 | Opens link from WhatsApp | The link preview is OK. The page loads with 3 font families | Trim fonts (P2) |
| 2 | Reads hero | Small 14px grey text full of "0.8s", "captchas", "#1". She can't tell what the app *does* for her | Hero now says what it does for her, in her words. **Still to do:** add one line in Hindi/Marathi under the H1 |
| 3 | Taps the big green "Get Free App on WhatsApp" | **Opens a chat with a fake number, and she gives up** | **B1: needs the real number** |
| 4 | Scrolls to see if it's real | Sees "₹15.4 Cr+", "0 Errors", "Postal Rule 1982". She has never heard of that rule and starts to doubt the rest | B4: back it up or drop it. A real agent photo and quote (with consent) works far better than numbers |
| 5 | Looks at the phone mockup | Tiny 8 to 10px text and two tab buttons; she isn't sure what's real | OK as decoration. **Suggest:** replace it with 2 to 3 real app screenshots labelled in plain words |
| 6 | Keeps scrolling | 30 screens: problem, ecosystem, khata, 6 features, 3 steps, AI, security, calculator, traction, pricing, FAQ, contact. Several sections repeat the same 4 points (sync, khata, freeze, lots) | **Suggest cutting to:** Hero → 3 problems → How it works (3 steps with screenshots) → Calculator → Is it safe? → Price → FAQ (6 questions) → Contact. Move the ecosystem, AI and feature-grid detail to a `/features` page |
| 7 | Looks for the price | Monthly/annual toggle, "SAVE 37% · 2 MO FREE" and "Future commercial tier" | Simplify: "Free during pilot. Later ₹199/month." One card |
| 8 | Wants to call | No phone number to call (WhatsApp only, and it's fake) | Add a `tel:` link. Many in this age group would rather call than type |
| 9 | Fills the demo form | 6 fields including "Agency Type" and "Estimated accounts" | Cut to Name + Mobile + Town. Ask the rest on the call |
| 10 | Desktop visit (her son's laptop) | The nav has 11 items | Cut to 5: How it works · Pricing · FAQ · Contact · [Get the app] |

---

## 6. Next steps, in order

1. **Real WhatsApp number** (B1), plus a callable phone number.
2. Testimonial and claims check (B3, B4).
3. Play Store listing, then add the badge and `installUrl` to the site.
4. Trim the home page (§5 step 6) and add real app screenshots.
5. Hindi home page `/hi/`, then the "how to" guide pages (§2.3).
6. Font and image weight (§3).
7. Register Google Search Console and Bing Webmaster for deee.in and submit the sitemap.

### Sources (market check)
- Competitor stats: [chrome-stats: DOP Agent Software RD MPKBY](https://chrome-stats.com/d/com.dopagent.collection)
- [POAS Post Office Agent Software (Flipkart)](https://flipkart.com/poas-post-office-agent-software-recurring-deposit/p/itmf7xh5wwpsdxat)
- ASLAAS number rule: [SB Order 32/2021 (taxguru)](https://taxguru.in/finance/updation-aslaas-card-number-agent-portal-mpkby-agents.html)
- [DOP agent portal guide (aggregator, unofficial)](https://indiapost.org/dop-agent-login)
- [POSB CBS Manual 2021](https://Www.Indiapost.Gov.In/VAS/DOP_PDFFiles/POSB_CBS_Manual_2021.pdf)
- [IPPB deposit and withdrawal limits](https://ippbonline.bank.in/documents/31498/0/Deposit+&amp;+withdrawal+limits.pdf/1f4d4c42-8344-a5ce-4682-dd2ba66d8cd6)

---

## 7. Round 2 changes (23 Nov 2026)

| Item | Change |
|---|---|
| WhatsApp | Every placeholder number replaced with **+91 81023 00528** (`wa.me/918102300528`) across 5 pages and `script.js`. Added `tel:` call links (contact card and footer) and `telephone` in the Organization schema |
| Stats | `₹15.4 Cr+` changed to **`₹2.4 Cr+`**. `100% Offline` changed to **"Offline Khata / Portal sync & submit need internet"** |
| Offline claims | FAQ (visible and schema) now says "Partly": the khata works offline, while portal sync and list submission need internet. Hero chip, security card, AI callout and schema `featureList` corrected to match |
| Unverified claims | "Postal Rule 1982" removed everywhere and replaced with "₹20k list limit" or "India Post cash list rules". "99.4% accuracy" removed from the FAQ |
| Testimonials | "Sanjay Gaikwad" replaced with 3 cards: **Rakesh Kumar Mandal** (Hinglish), **Anjali Kumari** and **Lalan Ji**. They swipe sideways on mobile and show in 3 columns on desktop. No Review/AggregateRating schema is added. **Confirm each person agreed to the wording and role** |
| Phone demo | The phone mockup is visually unchanged. It now plays an auto-demo: sync, 2nd-half dues, open customer, +₹100, khata tab, freeze-risk account, then repeats. A finger dot marks each tap and a "Live demo · step" caption shows below. It pauses on any real tap and resumes after 15s idle. It only runs while on screen and is skipped when the visitor has turned on reduced motion |
| Nav | 11 links reduced to 6: Features · How it works · Calculator · Pricing · FAQ · Contact. The mobile menu buttons are kept |
| Social image | `og-image.jpg` (131 KB, 1200×630) replaces the 504 KB PNG on all pages and in the sitemap |
| Sitemap | `lastmod` set to 2026-11-23, home `changefreq` set to weekly |
| Cache | `styles.css` and `script.js` set to `?v=3.3.0` |
| Forms | Name placeholder changed to "Your name". Phone placeholder changed to "10-digit mobile number" with a numeric keypad |

---

## 8. Pricing: competitor check and affordability

### Competitor prices (vendor sites, read 23 Nov 2026)

| Product | Platform | Price | Free tier | Portal sync / lists |
|---|---|---|---|---|
| **Agentricks** (Advait Software) | Windows desktop | Lite **₹400/yr** (200 accts, 1 agency) · Standard **₹800/DOP ID/yr** (unlimited) · Biz ₹35/ID/month (minimum 4) | 30-day trial | 1-click sync, captcha detection (experimental), DC/NDC lots, 1-click list submit, WhatsApp templates |
| **BachatDesk** (NIVI TechSolutions) | Web and Android | **Free up to 200 accounts** · 201–500: **₹299/mo** · 501–1,500: ₹499/mo · 1,501–5,000: ₹799/mo. Quarterly −10%, yearly −20% | 90-day trial | DOP import, lot filing ("6 seconds"), unlimited staff logins |
| Post Office Agent Software / POAS (Vardhaman) | Windows | ₹3,500 one-time plus ₹300/yr (2010 price, likely stale) | Trial | Offline schedule prep, upload |
| "Dop Agent Software RD MPKBY" (Play Store, about 89k installs, 2.8★) | Android | Couldn't read the listing (Play Store blocked the fetch) | — | — |
| **DOP Collect (yours, as shown on the site)** | Android, web and desktop | Pilot free · then **₹199/mo**, ₹499/qtr, ₹1,499/yr | Pilot | Sync + auto-captcha, khata, freeze alerts, lots, WhatsApp receipts, AI assistant |

### What agents earn (to judge affordability)
- **MPKBY agents get 4% commission on 5-year RD deposits**, unchanged when the rates for other schemes were cut to 0.5% in 2018. SAS agents get 0.5% on most other schemes. Commission is credited to the agent's savings account. (Sources: taxguru, staffnews. I found no 2025–26 change.)

| Agent size | Example book | Monthly deposits | Commission/month (4%) | ₹199/mo as % of commission |
|---|---|---|---|---|
| Small | 100 accounts × ₹500 | ₹50,000 | ₹2,000 | **10%** (feels expensive) |
| Mid | 300 accounts × ₹1,000 | ₹3,00,000 | ₹12,000 | 1.7% |
| Large | 800 accounts × ₹1,000 | ₹8,00,000 | ₹32,000 | 0.6% |

### Readout (decision is yours)
1. **₹199 flat is above the market for small agents.** BachatDesk is free up to 200 accounts and Agentricks costs ₹400/yr (about ₹33/mo). A 100-account agent would compare ₹2,388/yr against ₹0–400.
2. **It is cheap for mid and large agents**, and you are the only one offering on-phone sync, an offline khata, freeze alerts and WhatsApp receipts together. That justifies a premium at 300+ accounts.
3. **Option to consider:** slab pricing by active accounts, like BachatDesk, but with features they lack:
   - Up to 100 accounts: **Free** (beats Agentricks Lite and gives word-of-mouth among small agents)
   - 101–300: **₹99/mo** or ₹999/yr
   - 301–800: **₹199/mo** or ₹1,799/yr
   - 800+: **₹349/mo** or ₹2,999/yr
   - Yearly billing in rupees is easy to understand for this age group. Also offer UPI autopay
4. Whatever you choose, show it on the site as **one simple table** in place of the monthly/annual toggle and "SAVE 37%" badge. Older users trust a plain "₹ per year" figure more.

Sources: [Agentricks](https://www.advaitss.co.in/products/agentricks) · [BachatDesk pricing](https://bachatdesk.com/pricing/) · [Post Office Agent Software blog](https://postofficeagentsoftware.wordpress.com/) · [Agent commission (taxguru)](https://taxguru.in/finance/post-office-agent-commission-savings-schemes.html) · [MPKBY 4% retained, 2018 (staffnews)](https://www.staffnews.in/2018/11/post-office-small-saving-schemes-rate.html)
