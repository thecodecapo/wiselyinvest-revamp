# Wisely Invest website

Astro static site with Decap CMS, deployed to Render. Replaces the Wix site at wiselyinvest.com.
The structure follows the SEO audit and the Gujarat + Maharashtra local SEO playbook (Nov 2026).

## Run it

```bash
npm install
npm run dev          # http://localhost:4321
npm run build        # outputs dist/
```

Edit content locally in the CMS: run `npx decap-server` in a second terminal, then open http://localhost:4321/admin.

## Where things live

| What | Where |
|---|---|
| Business details (NAP, ARN, stats, form endpoint, GTM) | `src/data/site.json` (CMS: Site settings) |
| Service pillar pages (`/sip`, `/mutual-funds`…) | `src/content/services/*.md` |
| City landing page (`/mutual-fund-distributor-in-surat`) | `src/content/cities/*.md` |
| New fund offers (`/nfo`, `/nfo/{slug}`) | `src/content/nfos/*.md` (demo content; see below) |
| Blog posts (`/post/{slug}`, old Wix slugs kept) | `src/content/posts/*.md` |
| Testimonials, team | `src/content/testimonials`, `src/content/team` |
| Design tokens (colours, type, radius) | `:root` in `src/styles/global.css` |
| Redirects and headers | `render.yaml` |

Front-matter is validated at build time (`src/content.config.ts`): SEO titles over 60 characters or descriptions over 160 fail the build.

## Wording rules (mutual fund distributor)

Wisely Invest is an AMFI-registered mutual fund distributor, not a SEBI-registered Investment Adviser. Do not describe it, its team or its services with: advisor/adviser, IFA, wealth manager, financial planner, financial planning, financial or investment advice, free advice, or free portfolio review. Say "mutual fund distributor", "book a call", "goal-based SIPs". Sources: [AMFI FAQs on the role of MFDs](https://www.amfiindia.com/Themes/Theme1/downloads/FAQsonRoleofMFDsAdvts.pdf), [AMFI guidance on nomenclature](https://www.amfiindia.com/Themes/Theme1/downloads/AMFI_GUIDANCE_ON_MFD_NOMENCLATURE.pdf).

## New fund offers (NFOs)

Staff add and edit funds at `/admin` > New fund offers. Each file in `src/content/nfos` has `title`, `description`, `startDate`, `endDate`, `enabled`, `tags`, `presentation` (an uploaded file in `public/files/nfo`), `reasons`, `faqs`, `knowMore` and a body ("About the fund"). Empty sections are left off the page. A fund is listed only while it is enabled and between its two dates (India time); the browser rechecks this, so a fund closes on time without a rebuild.

Funds past their end date move to "Recently closed"; set `enabled: false` to take one off the site.

Funds marked `demo: true` are fictional and show a notice. The Kotak Infinity fund is real; its facts need checking against the fund house's ISID. While `NFO_DEMO` in `src/lib/nfo.ts` is `true`, all NFO pages stay out of search engines. Before launch: delete the demo files, set `NFO_DEMO` to `false`, and remove `nfo` from the sitemap filter in `astro.config.mjs`.

AMFI's distributor FAQs (Q.13) say distributors must use scheme marketing material supplied by the fund house, and need its prior approval for write-ups that name a scheme. Take the "Reasons to invest" text from the fund house and credit it as theirs.

## Applying the Claude Design system

Components only read the CSS variables in `:root`. Swap those values (and the font link in `src/layouts/Base.astro`) first; then adjust component styles in `global.css` where the design changes layout.

## Deploying on Render

1. In Render: **New > Blueprint**, pick this repo. `render.yaml` creates a static site that builds `main`, with PR previews on.
2. DNS stays on Wix until the demo is approved. To launch: add `www.wiselyinvest.com` as a custom domain in Render, then point DNS (Cloudflare) at it. Then change `site_url` and `display_url` in `public/admin/config.yml`, which the CMS uses for its View Live links, and add the new address to `ALLOWED_ORIGIN` on the admin server.
3. After launch: submit `https://www.wiselyinvest.com/sitemap-index.xml` in Search Console and set the target country to India.
4. Check that `/sip` (no trailing slash) serves the page directly on Render; canonicals and the sitemap use no trailing slash.

## Admin server

`/admin` (content) and `/admin/submissions` (contact forms) share one login, served by the small Node server in `oauth/`. The Blueprint runs it on Render as `wiselyinvest-cms-auth`, but it is plain Node and runs on any host: `cd oauth && npm ci && node server.mjs`.

| Setting | What it does |
|---|---|
| `ALLOWED_ORIGIN` | Site address, e.g. `https://wiselyinvest.onrender.com` (comma-separate several). Password login needs it |
| `ADMIN_USERS` | Username and password accounts, comma-separated. Make each entry with `node oauth/add-user.mjs <username>`; it holds a hash, never the password |
| `SESSION_SECRET` | Long random text that signs logins. Optional when `GITHUB_CLIENT_SECRET` is set |
| `CMS_GITHUB_TOKEN` | Lets those accounts edit content. A GitHub fine-grained token for this one repo, with read and write on Contents, Pull requests and Issues. It stays on the server |
| `CMS_REPO` | Content repo, defaults to `thecodecapo/wiselyinvest-revamp` |
| `DATABASE_URL` | Postgres for contact submissions. **Without it, submissions are kept in memory and lost on every restart: demo only** |
| `ANTHROPIC_API_KEY` | Claude API key for the summary on `/portfolio-review`. Set a monthly spend limit on it in the Claude Console |
| `REVIEW_DAILY_LIMIT` | Most AI summaries in a day, default 200 |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | Optional "Log in with GitHub", from a GitHub OAuth App with callback `{server}/callback`. Works for people with write access to the repo |

Moving to another host: set these there, then change the server address in `public/admin/config.yml` (`base_url`, `api_root`), `ADMIN_API` in `src/lib/site.ts` and `formEndpoint` in `src/data/site.json`.

On Render's free plan the server sleeps when idle, so the first login of the day can take about a minute. Locally you can skip the login: run `npx decap-server` next to `npm run dev`.

## Portfolio review

`/portfolio-review`: the visitor picks their CAS PDF, answers three questions and gets a report.

- **The PDF is read in the browser** (`src/lib/cas-pdf.ts`, `cas.ts`). It, its password and the investor's details never reach a server.
- **Facts only** (`src/lib/review.ts`). No ratings, fund picks, switches or projected gains: those are investment advice, which a distributor may not give.
- **AI summary, only if the visitor ticks the box.** Fund names, percentages and the three answers go to `POST /review` on the admin server (`oauth/review.mjs`), which calls Claude. Replies that read like advice are thrown away. Without `ANTHROPIC_API_KEY`, or if the call fails, the page shows its own text.
- **Yearly return (XIRR)** appears only for a detailed statement that starts from the first purchase and covers over a year.
- `public/files/sample-cas.pdf` is made up (`tests/make-sample-cas.py`). Its password is `ABCDE1234F`.

The layouts follow what CAMS and KFintech are known to print; check a few real statements before launch.

## Contact submissions

Forms post to `formEndpoint` in site settings, then go to `/thank-you`. If sending fails, the visitor gets a WhatsApp link with the same details. Leave `formEndpoint` empty to send everything to WhatsApp. Submissions are personal data: they are never written to this repo.

Before launch: set `DATABASE_URL`, replace the demo account, and add email alerts if the client wants them.
Calls, WhatsApp clicks and form submissions push `lead_click` / `lead_submit` events to `dataLayer` for GTM/GA4 once `gtmId` is set.

## Before launch (placeholders highlighted in yellow on the site)

- AMFI ARN, EUIN, real stats, email, team profiles, testimonials (real ones only)
- Confirm address: the Wix contact page says SNS Platina, Vesu; the Wix schema says City Light Road. Use one everywhere.
- Logo files (current site has green-background and black-background PNGs; the wordmark here is a placeholder)
- Legal review of `/disclosures`, `/termsandconditions`, `/privacy-policy`
- Blog migration: see `docs/blog-migration.md`
