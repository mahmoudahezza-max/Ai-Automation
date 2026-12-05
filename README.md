# AI Automation Course Website

A bilingual (Arabic / English) marketing and booking website for the **AI Automation** course, by Eng. Mahmoud Hezza (م. محمود حزه), with a booking chatbot, an owner admin dashboard, and a buyer area where approved students watch the recorded course videos.

The site is built around one idea: the AI agent is not available in the Arab region, but there is a specific way to use it in our countries, and this course teaches that way.

## What is in this repo

| File / folder | What it is |
|---|---|
| `index.html`, `style.css`, `script.js` | Public landing page (hero, 8 sessions, why this course, booking entry). No price anywhere on the page. |
| `chatbot/` | Booking chatbot front end and the Cloudflare Worker that runs it. |
| `admin.html` | Owner admin dashboard: bookings, approvals, course videos, audit log, access. |
| `course.html` | Buyer area: the unlocked video library for approved students. |
| `videos/test/` | Throwaway test clips (sessions 1 to 8, 12 seconds each) used to test playback end to end. The real recordings never go here. |
| `videos/trailer.mp4`, `videos/intro.mp4` | The 2 public landing videos (trailer and course intro). Not in the repo yet; the landing page shows clean placeholders for them until the files are sent. |
| `README.md` | This file. |

## Stack

- Static site on GitHub Pages (landing page, admin page, buyer page).
- Cloudflare Worker + Workers AI (vision) + KV for bookings, access grants, and the audit log.
- Google sign-in (Google Identity Services) for the admin page and the buyer area.
- Fonts: Arabic Cairo, English Inter, loaded from Google Fonts.
- Design tokens: Deep Navy `#0B2A4A`, Ocean `#0E5A8A`, Aqua `#2FB6C9`, Gold CTA `#E8B44A` (gold only on primary CTAs), White `#FFFFFF`. Radius 14 / 22. Soft navy shadows.

## Local setup

No build step. Open the pages directly, or serve the folder with any static server:

```bash
cd ~/workspace/github/ai-automation
python3 -m http.server 8000
```

Then open `http://localhost:8000/index.html`, `http://localhost:8000/admin.html`, or `http://localhost:8000/course.html`.

For the Worker (inside `chatbot/wrangler`):

```bash
cd chatbot/wrangler
npm install
npx wrangler dev
```

The admin page and the buyer area call the live Worker, so booking data only appears when the Worker is deployed and configured. If an endpoint is missing, the pages show a clean error message, never a broken page.

## How to change content

### Sessions and copy

Edit the `SESSIONS` array in `script.js`. Each session has an Arabic and an English title, short description, and details. The landing page cards, the admin video list, and the buyer session list all use the same session titles, so change them in one place.

The 8 sessions are:

1. Activation and Sending Emails (Part 1)
2. Sending Emails (Part 2)
3. Social Media Automation
4. Chatbot Creation and Automation
5. Automated Content and Publishing
6. Full-Stack Web Development
7. Domain Setup and Project Upload
8. Advanced Projects + 1 Billion Tokens

Bonuses: follow-up on results and progress all month, and similar tools in the future with operating tutorials.

### Price and payment numbers

Price and payment numbers live **only** in `chatbot/wrangler/wrangler.toml` under `[vars]`. Never put a price in `index.html`, `admin.html`, or `course.html`. The public pages show no price at all.

Pricing logic (decided by the owner, implemented server-side in the Worker):
- Single session: **$33 USD** normally, **$5 USD** only for visitors from weak-currency countries (where 1 USD buys more than 1 unit of the local currency, e.g. Egypt and most Arab/African/Asian countries). Strong-currency countries (the Gulf states, the Eurozone, the UK, Switzerland, the US, and others) pay $33. The tier decision is a deterministic country table in the Worker config; the visitor is never told about the rule.
- Full course: **session price × 8** (the course is 8 sessions, no discount).
- The chat asks the visitor for their country FIRST, then the plan choice (full course or single session), and only then shows a price.
- The Worker converts the USD amount to Egyptian pounds using the `USD_EGP_RATE` var (default `53.9`, checked against the live mid-market rate on 2026-12-05: 1 USD ≈ 53.89–53.92 EGP; update the var when the rate moves). Displayed EGP amounts are rounded to whole pounds. Reference amounts at 53.9 (the Worker computes them, do not hardcode): $5 ≈ 270 EGP per session, $33 ≈ 1,779 EGP per session, full course $40 ≈ 2,156 EGP / $264 ≈ 14,230 EGP. The chat shows the visitor **only the final EGP number**. Never USD, never both, never the conversion, never the reasoning.
- Payment details: Vodafone Cash `01227682314`, InstaPay `01143696699` (the InstaPay address is this phone number).

### Videos per session

The real course videos are not recorded yet. For testing, 8 throwaway test clips live at `videos/test/session-1.mp4` through `session-8.mp4` (12 seconds each, labelled on screen as test videos). `course.html` already plays them through the same access path the real videos will use: on session click it calls `GET /play?session=N` with the buyer's Google token, fetches the returned signed `/stream` URL, and plays the bytes as a blob object URL. The player never sees a direct file link.

The buyer page marks the test content clearly: a "فيديو تجريبي" badge on the player and on every session row, plus a note that these are temporary test videos and the real recordings arrive later. The "الفيديو هيتضاف قريب" empty state is only for sessions with no video at all, which does not apply while the test clips are wired.

When the real recordings arrive, follow the swap steps in [Swapping in the real videos](#swapping-in-the-real-videos). The real course videos must NEVER go in the public repo.

Session files work the same way: the "Session files" button stays disabled until files exist for that session.

### Site videos (10 total)

The site has 10 videos: 8 course sessions plus 2 landing videos.

- **8 course sessions (buyer area, `course.html`).** Test clips now (`videos/test/session-1.mp4` through `session-8.mp4`, 12 seconds each), real recordings later via private R2 storage. Gated: they play only through `GET /play` plus a signed `/stream` URL as a blob, for approved buyers.
- **2 landing videos (public marketing videos).** Clean placeholders until the files are sent:
  - Trailer: `videos/trailer.mp4`, card `id="trailer-video"` in the `#trailer` section. Caption "اسمع قبل ما تتصفح · ١:٢٠". Duration ١:٢٠ is a concept placeholder, not the real length.
  - Course intro: `videos/intro.mp4`, card `id="intro-video"` in the `#why` section. Caption "فيديو تعريفي · مع م. محمود حزه". Duration ٢:٤٠ is a concept placeholder, not the real length.
- When a landing file arrives, drop it at the path above and swap that card's placeholder for a `<video>` with the same custom chrome as the buyer player (navy-gradient card, centered round play button, gold progress bar). No browser default controls on any video element.

The 8 course videos stay separate from the 2 landing videos: course videos are gated buyer content, landing videos are public.

### Language

The AR/EN switch flips the whole page between Arabic (RTL, Cairo font) and English (LTR, Inter font) and persists the choice in `localStorage` under the key `lang`. Copy lives in the `I18N` dictionary in each page's script.

## How the AI verification works

When a visitor books, they pay outside the site and upload a screenshot of the transfer in the chatbot. The Worker then:

1. Accepts images only, max 8 MB, max 3 upload attempts per session.
2. Sends the image to the Workers AI vision model (LLaVA) with a strict prompt that returns JSON only: whether it is a real transfer receipt, whether the destination matches ours, the amount, the currency, the date seen, a confidence score, and a reason.
3. The prompt is conservative: if the image is not clearly a transfer receipt, or the destination does not match, or the amount does not match the selected plan, or the date is not recent, the model must return the failing field as false or null with a low confidence.
4. If every check passes with high confidence, the booking is saved as `pending` and the visitor sees "The transfer was received, we will reply to you" plus an order reference (`AI-####`). Nothing is unlocked automatically.
5. If a check fails, the chatbot asks for a clearer screenshot or offers human support.

All verification happens server-side only. The client never decides. Screenshots are stored privately in KV, never as public URLs, and the admin sees them only through an admin-only Worker endpoint with a Bearer token.

The admin reviews each pending booking (screenshot, AI checklist, confidence), then approves, rejects (with an optional reason), grants access, or adds a note. Approving unlocks the video library and sends the student a WhatsApp message.

## How to deploy

### 1. Worker

The Worker source lives at `chatbot/worker.js`. Before deploying, copy it into the wrangler folder (wrangler deploys `worker.js` from there):

```bash
cp chatbot/worker.js chatbot/wrangler/worker.js
cd chatbot/wrangler
npx wrangler kv namespace create ai-automation-bookings
npx wrangler kv namespace create ai-automation-limits
```

Copy the two namespace IDs into `wrangler.toml` (the `kv_namespaces` bindings), fill in every `[vars]` value from the table below, then deploy:

```bash
npx wrangler deploy
```

The Worker must be live at `https://ai-automation-chat.shipopt-calc.workers.dev`, because `admin.html` and `course.html` call that exact base URL.

### 2. Static site

```bash
gh repo create Ai-Automation --public
git init
git add .
git commit -m "AI Automation course site: landing, booking chatbot, admin, buyer area"
git branch -M main
git remote add origin https://github.com/mahmoudahezza-max/Ai-Automation.git
git push -u origin main
```

Then enable GitHub Pages for the repo (Settings, Pages, deploy from the `main` branch, root folder). The admin page is live at `/admin.html` and the buyer area at `/course.html`.

### 3. Post-deploy checklist

1. Open the landing page and switch AR/EN. Check the layout in both languages.
2. Submit a test booking with a real transfer screenshot in the chatbot. Confirm it appears in the admin as pending.
3. Approve it in the admin. Confirm the student gets the WhatsApp message.
4. Sign in to the buyer area with the student's Google account. Confirm the videos unlock.
5. Confirm no price appears on any public page, and no video or screenshot link is reachable without sign-in.

## Config reference (Worker vars)

Every variable lives in `chatbot/wrangler/wrangler.toml` under `[vars]`. Set them all before the chatbot goes live.

| Variable | What to set | Status |
|---|---|---|
| `PRICE_SINGLE_USD_WEAK` | Single session price in USD for weak-currency countries: `5` | Set |
| `PRICE_SINGLE_USD_STRONG` | Single session price in USD for strong-currency countries: `33` | Set |
| `FULL_COURSE_SESSIONS` | Number of sessions in the full course: `8` | Set |
| `USD_EGP_RATE` | USD to EGP rate used to convert prices for display: `53.9` (checked 2026-12-05, mid-market ≈ 53.89–53.92; update when the rate moves) | Set, verify at deploy |
| `CURRENCY` | Currency shown to the visitor: `EGP` (only EGP is ever displayed) | Set |
| `VODAFONE_CASH_NUMBER` | Vodafone Cash number that receives payments: `01227682314` | Set |
| `INSTAPAY_ADDRESS` | InstaPay address that receives payments: `01143696699` (a phone number) | Set |
| `VIDEO_SOURCE` | Video source: `repo-test` now (throwaway test clips in the repo), `r2` when the real videos are ready | Set |

`ADMIN_EMAIL` and `GOOGLE_CLIENT_ID` are constants in `chatbot/worker.js`, not wrangler vars: admin Google account `mahmoudahezza@gmail.com`, Google OAuth client ID `479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com`. The Worker base URL is `https://ai-automation-chat.shipopt-calc.workers.dev`. The vision model (LLaVA), the 8 MB upload limit, and the 3 attempts per booking session are also constants in `worker.js`.

Full course price = single session price × 8 (no discount). The country tier table lives in the Worker config; see `chatbot/worker.js`.

No secret is ever committed. API keys and tokens stay in Wrangler secrets or environment variables, never in the repo.

## Worker endpoints used by the pages

| Endpoint | Used by | Purpose |
|---|---|---|
| `GET /bookings?status=` | Admin | List bookings, optionally filtered by status |
| `POST /approve` `{orderRef}` | Admin | Approve a booking |
| `POST /reject` `{orderRef, reason}` | Admin | Reject a booking, optional reason |
| `POST /grant` `{orderRef}` | Admin | Grant course access to the student |
| `POST /notes` `{orderRef, note}` | Admin | Save a note on a booking |
| `POST /test-booking` `{}` | Admin | Create one clearly-marked test booking (pending, full course, no receipt, no AI check) |
| `POST /delete-booking` `{orderRef}` | Admin | Delete a TEST booking only; refuses real bookings |
| `POST /videos` `{session, published}` | Admin | Toggle a session published or not |
| `GET /audit` | Admin | Activity log (timestamp, actor, action) |
| `GET /screenshot?orderRef=` | Admin | Private screenshot, admin Bearer token only |
| `GET /videos` | Admin | The 8 sessions with their published flags |
| `GET /my-access` | Buyer | Returns `{hasAccess, sessionsAllowed, name}` for the signed-in Google account |
| `GET /play?session=` | Buyer | Returns a signed, 5-minute `/stream` URL for a granted session, or 403 `no_grant` |
| `GET /stream?session=&token=` | Buyer | The video bytes for a valid one-time token, `video/mp4`, `Cache-Control: no-store`, Range supported |

## Test checklist

How to test the lock end to end, using the throwaway test clips:

1. **No grant, nothing plays.** Sign out, or sign in with a Google account that has no grant. The sessions show locked (lock icon and a "مقفل" badge), clicking one plays nothing, and `GET /play?session=1` with that account's token returns 403.
2. **Grant, then play.** Submit a test booking in the chat, approve it in the admin, grant access, then sign in to `course.html` as the buyer. The sessions unlock and play. Each clip is 12 seconds, labelled on screen as a test video, with a "فيديو تجريبي" badge on the player and on every session row.
   **Faster: the admin's "Test booking" button.** In the dashboard, "حجز تجريبي" creates one pending test booking (full course, buyer email `mahmoudhezza2003@gmail.com`) with no receipt and no AI check, so the whole approve/reject/grant/notes flow can be tried without a real payment. Only one test booking exists at a time. It is excluded from the totals and revenue, and it is marked "تجريبي" everywhere. Delete it with "مسح الحجز التجريبي" in its detail panel; the delete endpoint refuses real bookings.
3. **No direct video URL works without a grant.** `GET /stream?session=1` without a token returns 403. A token issued for another session returns 403 when used for a different session. An expired token (older than 5 minutes) returns 403.
4. **Watermark.** While a video plays, check that the buyer's name and email appear as a watermark on the video, that it moves to a new random spot every 10 to 15 seconds, and that a small static copy stays in the corner.

## Swapping in the real videos

The test clips at `videos/test/session-N.mp4` are throwaway. They may stay in the repo for the test only. The real course videos must NEVER go in the public repo. Swap them in like this:

1. Upload the real recordings to PRIVATE R2 storage, named `session-1.mp4` through `session-8.mp4`. Never put them in the repo, in a public folder, or behind a public link.
2. In `chatbot/wrangler/wrangler.toml`, set `VIDEO_SOURCE = "r2"`.
3. In the same file, uncomment the `[[r2_buckets]]` binding and put the real bucket name in `bucket_name`.
4. Redeploy the Worker (`npx wrangler deploy`).
5. Delete the test clips from the repo (`videos/test/session-*.mp4`).
6. In `course.html`, set `IS_TEST_VIDEO = false` so the "فيديو تجريبي" badges and the test note disappear, and replace the placeholder durations in the `SESSIONS` array with the real recorded lengths.
7. Re-run the test checklist above against a real session.

No player code changes are needed for the swap: the player already plays whatever `/play` and `/stream` return.

## What this protects and what it cannot

Be honest about this. NO website can block OS-level screen recording, or filming the screen with another device. Not even big streaming platforms can do that on desktop. Nothing in this setup claims otherwise, in the UI or in these docs.

What this setup does:

- **No downloads.** Videos are served only as blob object URLs from a Worker-issued signed URL. The video element has `controlslist="nodownload"`, picture-in-picture is disabled, there is no download button anywhere, and the player never sees a direct file link.
- **No shareable links.** The `/stream` URL carries a one-time token that expires after 5 minutes and is bound to one session. Without a grant there is no URL at all: `/play` returns 403, and `/stream` without a valid token returns 403.
- **Every recording is traceable.** The signed-in buyer's name and email are watermarked on the video, moving to a random spot every 10 to 15 seconds, plus a small static copy in the corner. Any screen recording carries the buyer's identity, so a leak is traceable to the buyer.
- **Best-effort deterrents.** Right-click and dragging are disabled on the player, text selection is disabled on the course page, and Ctrl+S, Ctrl+P, and PrintScreen pause the video and blank it. The video also pauses and blanks when the tab becomes hidden or when devtools is likely open (a basic window-size heuristic). These are heuristics, not guarantees.

## Still needed from the owner

- Verify the `USD_EGP_RATE` value in `wrangler.toml` at deploy time (update it whenever the exchange rate moves).
- The 2 landing videos: trailer (`videos/trailer.mp4`) and course intro (`videos/intro.mp4`). See [Site videos (10 total)](#site-videos-10-total).
- Real recorded course videos for all 8 sessions (the test clips are placeholders), plus any session files.
- Real session durations to replace the placeholder durations in `course.html`.
