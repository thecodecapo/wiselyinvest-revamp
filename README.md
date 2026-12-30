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

Each file in `src/content/nfos` has `title`, `startDate`, `endDate`, `enabled`, `tags` and a body. The first paragraph of the body is the description on the listing page. A fund is listed only while it is enabled and between its two dates (India time); the browser rechecks this, so a fund closes on time without a rebuild.

Funds past their end date move to "Recently closed"; set `enabled: false` to take one off the site.

Funds marked `demo: true` are fictional and show a notice. The Kotak Infinity fund is real; its facts need checking against the fund house's ISID. While `NFO_DEMO` in `src/lib/nfo.ts` is `true`, all NFO pages stay out of search engines. Before launch: delete the demo files, set `NFO_DEMO` to `false`, and remove `nfo` from the sitemap filter in `astro.config.mjs`.

AMFI's distributor FAQs (Q.13) say distributors must use scheme marketing material supplied by the fund house, and need its prior approval for write-ups that name a scheme. Take the "Investment rationale" text from the fund house and credit it as theirs.

## Applying the Claude Design system

Components only read the CSS variables in `:root`. Swap those values (and the font link in `src/layouts/Base.astro`) first; then adjust component styles in `global.css` where the design changes layout.

## Deploying on Render

1. In Render: **New > Blueprint**, pick this repo. `render.yaml` creates a static site that builds `main`, with PR previews on.
2. DNS stays on Wix until the demo is approved. To launch: add `www.wiselyinvest.com` as a custom domain in Render, then point DNS (Cloudflare) at it.
3. After launch: submit `https://www.wiselyinvest.com/sitemap-index.xml` in Search Console and set the target country to India.
4. Check that `/sip` (no trailing slash) serves the page directly on Render; canonicals and the sitemap use no trailing slash.

## CMS login on the live site

`/admin` signs in with GitHub through a tiny OAuth service in `oauth/` (deployed by the Blueprint as `wiselyinvest-cms-auth`).

1. GitHub > Settings > Developer settings > OAuth Apps > **New OAuth App**
   - Homepage URL: your site URL (e.g. `https://wiselyinvest.onrender.com`)
   - Authorization callback URL: `https://wiselyinvest-cms-auth.onrender.com/callback`
2. In Render, open `wiselyinvest-cms-auth` > Environment and set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (from the OAuth App) and `ALLOWED_ORIGIN` (the site URL, comma-separate several).
3. If Render gives the auth service a different URL, update `backend.base_url` in `public/admin/config.yml` and the callback URL in the OAuth App.

The free Render plan sleeps when idle, so the first login of the day can take ~30 seconds.
Locally you can skip all this: run `npx decap-server` next to `npm run dev`.

## Lead form

`formEndpoint` in site settings is empty, so forms open WhatsApp with the lead's details pre-filled. Point it at any JSON endpoint (Formspree, a Google Apps Script, a CRM webhook) to receive submissions directly; the form then redirects to `/thank-you`.
Calls, WhatsApp clicks and form submissions push `lead_click` / `lead_submit` events to `dataLayer` for GTM/GA4 once `gtmId` is set.

## Before launch (placeholders highlighted in yellow on the site)

- AMFI ARN, EUIN, real stats, email, team profiles, testimonials (real ones only)
- Confirm address: the Wix contact page says SNS Platina, Vesu; the Wix schema says City Light Road. Use one everywhere.
- Logo files (current site has green-background and black-background PNGs; the wordmark here is a placeholder)
- Legal review of `/disclosures`, `/termsandconditions`, `/privacy-policy`
- Blog migration: see `docs/blog-migration.md`
