# News CMS Frontend (Next.js, server mode)

Bilingual (Arabic RTL / English LTR) public site + admin panel for the NestJS backend. The app runs as a Node server (`output: 'standalone'`).

## Run
```bash
npm install
cp .env.example .env.local     # API_URL=http://localhost:3001/api
npm run dev                    # http://localhost:3000  (backend must be running)
```
Production: `npm run build`, then `npm start` (or the Dockerfile). The addresses below are read **when the server starts**, so changing one only needs a restart, not a rebuild.

| Variable | Meaning |
|---|---|
| `API_URL` | the API as the visitor's browser reaches it (also used for image and file addresses) |
| `INTERNAL_API_URL` | optional: the API as this server reaches it, when different (e.g. `http://backend:3001/api` on the Docker network) |
| `SITE_URL` | the public address of the website: canonical links, `/sitemap.xml`, `/robots.txt` |

Checks: `npm run typecheck`, `npm test`, `npm run build`.

## What is rendered on the server
The article page (`/{lang}/news/{id}/`), static pages (`/{lang}/pages/{slug}/`) and the home page are read from the API on the server, so the content is already in the HTML that search engines and link previews receive, and visitors see it without a loading spinner. Each of these routes does the same three things:

1. `page.tsx` (a server component) reads the record with `src/lib/server-api.ts` and exports `generateMetadata` (title, description, Open Graph, canonical link; articles also get `NewsArticle` JSON-LD);
2. it hands the record to the existing client component as `initial` (`components/site/news-detail.tsx`, `static-page.tsx`, `home-view.tsx`), which keeps all interactive behaviour (edit button, slider, share, retry);
3. **if the server cannot read the record** (API unreachable, members-only item, missing) the client component loads it in the browser exactly as before, and the page is marked `noindex`.

The site shell (`(site)/layout.tsx`) also reads the settings and categories on the server, so the site title, description and icon come from Settings → branding in every page's `<title>` / `<meta>`.

The visitor's IP address and browser are forwarded to the API, so the per-visitor view counter keeps counting real visitors (not the frontend server).

Other pages (lists, search, forms, admin) are still client-rendered. To convert one, copy the pattern of `app/[lang]/(site)/pages/[slug]/page.tsx`.

`/sitemap.xml` lists the home page, static pages and the newest 1,000 articles per language; `/robots.txt` keeps the admin and profile areas out of search engines. Both need `SITE_URL`.

## Backend settings that must match
- `CORS_ORIGINS` = the exact origin of this site (e.g. `https://sanabilalsham.org`).
- Auth uses the HttpOnly cookie set by `/auth/login` (`credentials: 'include'`, no token in JS).
  - Same site (site and API on the same domain/subdomains): `COOKIE_SAMESITE=lax`, `COOKIE_SECURE=true` over HTTPS.
  - Different domains: `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` (HTTPS required).
  - Sign-in length: `JWT_EXPIRES_IN` is the short access cookie (default `30m`); it is renewed silently from the rotating refresh cookie, which lasts `REFRESH_EXPIRES_IN` (default `30d`) and is only sent to `/api/auth` (`REFRESH_COOKIE_PATH` if a proxy changes the prefix). People who keep working are never signed out; someone idle longer than `REFRESH_EXPIRES_IN` signs in again.
- The API also needs the new `GET /public/settings` endpoint (included in the updated backend zip).

## Routes
| Route | What |
|---|---|
| `/` | redirects to `/ar/` (or the last chosen language) |
| `/{ar,en}/` | home: ticker, hero, featured (latest 5 news marked as featured, or mentioning "رئيس الغرفة"), latest, team, services, testimonials, partners, experts, statistics, company, contact. Order/visibility/titles come from `sections_home` settings |
| `/{lang}/news/?category=&subcategory=&page=` | list with filters |
| `/{lang}/news/{id}/` | article: gallery, rich body, topics, share, related, view count (the same pattern for `documents`, `gallery`, `services`, `training`, `occasions`, `committees`, `board`; static pages are `/{lang}/pages/{slug}/`) |
| `/{lang}/search/?q=` | search (min 2 chars) |
| `/{lang}/login`, `/register` | not linked from the navigation (open by URL) |
| `/{lang}/privacy`, `/terms`, `/sitemap` | text from settings category `pages` (`privacy_ar` ... JSON `{"title","body"}`) |
| `/{lang}/profile` | own profile (avatar, CV, password) |
| `/{lang}/admin` | dashboard |
| `/{lang}/admin/news`, `/admin/sections/{CODE}` | unified tables for regular news and the 8 special sections |
| `/{lang}/admin/news/edit?id=` / `?section=CODE` / `?new=1` | create/edit form |
| `/{lang}/admin/{users,roles,settings,cities,messages,audit,profile}` | management pages |

Detail pages use a path per record (`/news/123/`, `/pages/about/`). The app runs as a Node server (`output: 'standalone'`), not a static export, so a page can exist for any id. The old `/view/?id=` and `/pages/view/?slug=` addresses no longer exist as pages: `src/middleware.ts` redirects them (308) to the clean address so old bookmarks, sent e-mails and saved menu items keep working.

The shared top bar, navigation, and footer wrap every public page (including login and registration); the admin area uses its own dashboard navigation. News publishes immediately by default, while scheduled news becomes published when its scheduled time arrives.

## How it follows the SRS
- Every admin table uses one `DataTable`: global search, column filters, date range, page size 10/20/all, server-side paging, row numbers, checkbox + select-all + confirmed bulk delete, CSV/Excel export and print with a column picker.
- Menu items and buttons are hidden by permission (UI hint only; the API enforces every permission and returns 403).
- Special-section forms pin the main category. Changing a category / adding a new one needs `news.category.change` / `news.category.create`.
- Images: thumbnails, zoom, remove/undo existing, add new (marked "New"); nothing is saved until you press Save.
- Optional settings (phone, social links, map, logo ...) are hidden when empty. Partners show logos only.
- RTL/LTR switches `lang`/`dir` on `<html>`; layout uses logical properties (`start/end`).
