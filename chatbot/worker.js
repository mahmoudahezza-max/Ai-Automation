// AI Automation booking chatbot, Cloudflare Worker (free tier)
// Same shape as the seminar chatbot worker: Google ID-token verification
// via JWKS, Workers AI vision for receipt checks, KV for storage.
// Required bindings (set in wrangler.toml):
//   - AI binding: Workers AI (free tier, no API key needed)
//   - KV namespace binding: BOOKINGS (bookings, grants, notes, videos, audit log)
//   - KV namespace binding: LIMITS (rate limits)
// Config comes from env vars in wrangler.toml [vars], never hardcoded here.
// Prices are USD in env vars only, converted to EGP inside this Worker.
// The client NEVER sees USD values, the tier rule, or the tier table.
// The booking chat requires Google sign-in BEFORE booking, so every
// booking is tied to a verified Google account. /upload verifies the
// Google ID token and stores the verified Google identity with the
// booking; the admin endpoints additionally require the ADMIN_EMAIL
// account, and /my-access and /play require any signed-in Google
// account with a grant.
//
// Public endpoints (no auth):
//   - GET  /config?country=<code or name>&plan=<full|single>
//                                               -> EGP prices for that country tier, payment details, configured flag
// Booking endpoint (Google ID token required):
//   - POST /upload { name, email, phone, country, plan, imageBase64, mimeType, sessionId }
//                                               -> AI receipt check, { ok, orderRef } or { ok:false, reason, attemptsLeft }
// Admin endpoints (Google token + ADMIN_EMAIL only):
//   - GET  /bookings?status=<pending|approved|rejected|failed_check>
//   - GET  /bookings?orderRef=<ref>             -> one booking, with screenshot
//   - POST /approve { orderRef }
//   - POST /reject  { orderRef, reason }
//   - POST /grant   { orderRef }
//   - POST /notes   { orderRef, note }
//   - GET  /videos                               -> the 8 sessions with published flags
//   - POST /videos  { session, published }
//   - GET  /screenshot?orderRef=<ref>           -> the stored receipt image bytes
//   - GET  /audit                               -> audit entries, newest first
//   - GET  /play?session=<n>                    -> one-time stream token for a granted session
//   - GET  /stream?session=<n>&token=<token>    -> the video bytes (token is the auth)
// Buyer endpoint (any signed-in Google account):
//   - GET  /my-access                           -> whether this Google account has an approved grant
//
// Video playback: /play checks the same grant helper as /my-access, then
// issues a random one-time token (5-minute TTL, bound to email + session).
// /stream validates that token and proxies the clip bytes; the player only
// ever sees the /stream URL, never a direct file link. VIDEO_SOURCE picks
// the clip source: "repo-test" now (throwaway test clips in the repo),
// "r2" later (private R2 bucket, binding added at that point).

const GOOGLE_CLIENT_ID = "479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com";
const ADMIN_EMAIL = "mahmoudahezza@gmail.com";
const ALLOWED_ORIGIN = "https://mahmoudahezza-max.github.io";

const VISION_MODEL = "@cf/llava-hf/llava-1.5-7b-hf";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_UPLOADS_PER_IP_PER_HOUR = 10;
const MAX_ATTEMPTS_PER_SESSION = 3;
const CONFIDENCE_THRESHOLD = 0.8;
const RECEIPT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // a receipt counts as recent within 7 days
const ORDER_COUNTER_KEY = "counter:order";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---- pricing: USD in env vars, converted to whole EGP here ----
// Session price in USD depends on the visitor's country tier (see below).
// The full course costs session price times the session count from env.
// EGP amounts are rounded to whole pounds. USD values never leave this Worker.

function egpPrices(env) {
  const rate = parseFloat(String(env.USD_EGP_RATE || ""));
  const weakUsd = parseFloat(String(env.PRICE_SINGLE_USD_WEAK || ""));
  const strongUsd = parseFloat(String(env.PRICE_SINGLE_USD_STRONG || ""));
  const sessions = parseInt(String(env.FULL_COURSE_SESSIONS || "8"), 10);
  if (![rate, weakUsd, strongUsd].every(Number.isFinite)) return null;
  if (rate <= 0 || weakUsd <= 0 || strongUsd <= 0) return null;
  if (!Number.isFinite(sessions) || sessions < 1) return null;
  return {
    sessions,
    weak: {
      single: Math.round(weakUsd * rate),
      full: Math.round(weakUsd * sessions * rate),
    },
    strong: {
      single: Math.round(strongUsd * rate),
      full: Math.round(strongUsd * sessions * rate),
    },
  };
}

function isConfigured(env) {
  if (egpPrices(env) === null) return false;
  const vodafone = String(env.VODAFONE_CASH_NUMBER || "").trim();
  const instapay = String(env.INSTAPAY_ADDRESS || "").trim();
  return vodafone !== "" && instapay !== "" && instapay !== "TBD";
}

// ---- country tier table (deterministic, explicit, testable) ----
// Weak-currency tier: countries where 1 USD buys more than 1 unit of the
// local currency. Strong-currency tier: Gulf states, the Eurozone, the UK,
// Switzerland, the US, and other places where 1 USD buys less than 1 unit.
// Every country not listed as strong is weak, EXCEPT an unrecognised
// country, which defaults to strong: the lower price applies only when
// the country is confirmed to be weak-currency.

const STRONG_TIER_CODES = new Set([
  "KW", "SA", "AE", "QA", "BH", "OM", // Gulf
  "US", "GB", "CH", "LI", // dollar, pound, franc
  "AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT",
  "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK", // Eurozone
  "AD", "MC", "SM", "VA", "ME", "XK", // euro users
]);

// Visitor-facing country names, normalised to lowercase, map to ISO codes.
const COUNTRY_NAMES_EN = {
  "egypt": "EG", "saudi arabia": "SA", "saudi": "SA",
  "united arab emirates": "AE", "uae": "AE", "emirates": "AE",
  "kuwait": "KW", "qatar": "QA", "bahrain": "BH", "oman": "OM",
  "jordan": "JO", "palestine": "PS", "lebanon": "LB", "iraq": "IQ",
  "syria": "SY", "yemen": "YE", "sudan": "SD", "libya": "LY",
  "tunisia": "TN", "algeria": "DZ", "morocco": "MA", "mauritania": "MR",
  "somalia": "SO", "djibouti": "DJ", "comoros": "KM",
  "turkey": "TR", "turkiye": "TR",
  "united states": "US", "usa": "US", "america": "US",
  "united kingdom": "UK", "uk": "UK", "britain": "GB", "england": "GB",
  "germany": "DE", "france": "FR", "canada": "CA",
  "india": "IN", "pakistan": "PK", "bangladesh": "BD", "sri lanka": "LK",
  "nepal": "NP", "indonesia": "ID", "malaysia": "MY", "philippines": "PH",
  "thailand": "TH", "vietnam": "VN", "japan": "JP", "china": "CN",
  "south korea": "KR", "korea": "KR",
  "australia": "AU", "new zealand": "NZ",
  "brazil": "BR", "argentina": "AR", "mexico": "MX", "chile": "CL",
  "colombia": "CO", "peru": "PE",
  "nigeria": "NG", "kenya": "KE", "south africa": "ZA", "ethiopia": "ET",
  "ghana": "GH", "spain": "ES", "italy": "IT", "netherlands": "NL",
  "holland": "NL", "belgium": "BE", "switzerland": "CH", "austria": "AT",
  "sweden": "SE", "norway": "NO", "denmark": "DK", "finland": "FI",
  "ireland": "IE", "portugal": "PT", "greece": "GR", "poland": "PL",
  "ukraine": "UA", "russia": "RU", "malta": "MT", "cyprus": "CY",
};

const COUNTRY_NAMES_AR = {
  "مصر": "EG", "السعودية": "SA", "السعوديه": "SA",
  "الإمارات": "AE", "الامارات": "AE", "الكويت": "KW", "قطر": "QA",
  "البحرين": "BH", "عمان": "OM", "سلطنة عمان": "OM",
  "الأردن": "JO", "الاردن": "JO", "فلسطين": "PS", "لبنان": "LB",
  "العراق": "IQ", "سوريا": "SY", "اليمن": "YE", "السودان": "SD",
  "ليبيا": "LY", "تونس": "TN", "الجزائر": "DZ", "المغرب": "MA",
  "موريتانيا": "MR", "الصومال": "SO", "جيبوتي": "DJ", "جزر القمر": "KM",
  "تركيا": "TR", "أمريكا": "US", "امريكا": "US", "الولايات المتحدة": "US",
  "بريطانيا": "GB", "إنجلترا": "GB", "انجلترا": "GB",
  "ألمانيا": "DE", "المانيا": "DE", "فرنسا": "FR", "كندا": "CA",
  "الهند": "IN", "باكستان": "PK", "بنجلاديش": "BD",
  "إندونيسيا": "ID", "اندونيسيا": "ID", "ماليزيا": "MY",
  "الفلبين": "PH", "تايلاند": "TH", "فيتنام": "VN", "اليابان": "JP",
  "الصين": "CN", "كوريا": "KR", "أستراليا": "AU", "استراليا": "AU",
  "نيوزيلندا": "NZ", "البرازيل": "BR", "الأرجنتين": "AR",
  "الارجنتين": "AR", "المكسيك": "MX", "تشيلي": "CL",
  "كولومبيا": "CO", "بيرو": "PE", "نيجيريا": "NG", "كينيا": "KE",
  "جنوب أفريقيا": "ZA", "إثيوبيا": "ET", "اثيوبيا": "ET", "غانا": "GH",
  "إسبانيا": "ES", "اسبانيا": "ES", "إيطاليا": "IT", "ايطاليا": "IT",
  "هولندا": "NL", "بلجيكا": "BE", "سويسرا": "CH", "النمسا": "AT",
  "السويد": "SE", "النرويج": "NO", "الدنمارك": "DK", "فنلندا": "FI",
  "أيرلندا": "IE", "ايرلندا": "IE", "البرتغال": "PT", "اليونان": "GR",
  "بولندا": "PL", "أوكرانيا": "UA", "اوكرانيا": "UA", "روسيا": "RU",
  "مالطا": "MT", "قبرص": "CY",
};

function resolveCountryCode(input, request) {
  if (input) {
    const raw = String(input).trim();
    if (/^[A-Za-z]{2}$/.test(raw)) return raw.toUpperCase();
    const enKey = raw.toLowerCase().replace(/\s+/g, " ").trim();
    if (COUNTRY_NAMES_EN[enKey]) return COUNTRY_NAMES_EN[enKey];
    const arKey = raw.replace(/\s+/g, " ").trim();
    if (COUNTRY_NAMES_AR[arKey]) return COUNTRY_NAMES_AR[arKey];
  }
  const cf = request && request.cf && request.cf.country;
  if (cf && /^[A-Za-z]{2}$/.test(String(cf))) return String(cf).toUpperCase();
  return null;
}

function tierForCountry(code) {
  if (!code) return "strong";
  return STRONG_TIER_CODES.has(code) ? "strong" : "weak";
}

// ---- Google ID token verification (Google Identity Services) ----

function b64urlDecode(str) {
  str = str.replace(/-/g, "+").replace(/_/g, "/");
  while (str.length % 4) str += "=";
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

let jwksCache = { keys: null, fetchedAt: 0 };

async function getJwks(force = false) {
  const now = Date.now();
  if (!force && jwksCache.keys && now - jwksCache.fetchedAt < 3600_000) return jwksCache.keys;
  const res = await fetch("https://www.googleapis.com/oauth2/v3/certs");
  if (!res.ok) throw new Error("JWKS fetch failed");
  const data = await res.json();
  jwksCache = { keys: data.keys || [], fetchedAt: now };
  return jwksCache.keys;
}

// Returns { sub, email, name, picture } on success, null on any failure.
async function verifyGoogleToken(idToken) {
  try {
    if (!idToken || typeof idToken !== "string") return null;
    const parts = idToken.split(".");
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(b64urlDecode(headerB64)));
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64)));
    if (header.alg !== "RS256" || !header.kid) return null;

    let keys = await getJwks();
    let jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) {
      keys = await getJwks(true); // key rotated: refetch once
      jwk = keys.find((k) => k.kid === header.kid);
      if (!jwk) return null;
    }
    const key = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const ok = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      key,
      b64urlDecode(sigB64),
      new TextEncoder().encode(headerB64 + "." + payloadB64)
    );
    if (!ok) return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") return null;
    if (payload.aud !== GOOGLE_CLIENT_ID) return null;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (!payload.sub) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email || ""),
      name: String(payload.name || ""),
      picture: String(payload.picture || ""),
    };
  } catch (e) {
    console.error("token verify error:", e && e.message ? e.message : String(e));
    return null;
  }
}

function authProfile(request) {
  const h = request.headers.get("Authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  return verifyGoogleToken(m[1].trim());
}

// ---- helpers ----

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders() },
  });
}

function nowIso() {
  return new Date().toISOString();
}

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Full course covers all sessions, a single session covers session 1.
function sessionsForPlan(plan) {
  return plan === "full" ? 8 : 1;
}

async function audit(env, action, actor, orderRef, meta, detail) {
  const ts = nowIso();
  const key = "audit:" + ts + ":" + (orderRef || "none") + ":" + Math.floor(Math.random() * 1000000).toString(36);
  try {
    await env.BOOKINGS.put(
      key,
      JSON.stringify({ ts, action, actor: actor || "", orderRef: orderRef || null, meta: meta || {}, detail: detail || "" })
    );
  } catch (e) {
    console.error("audit write failed:", e && e.message ? e.message : String(e));
  }
}

async function nextOrderRef(env) {
  const raw = await env.BOOKINGS.get(ORDER_COUNTER_KEY);
  const n = (parseInt(raw || "0", 10) || 0) + 1;
  await env.BOOKINGS.put(ORDER_COUNTER_KEY, String(n));
  return "AI-" + String(n).padStart(4, "0");
}

async function getBooking(env, orderRef) {
  const raw = await env.BOOKINGS.get("booking:" + orderRef);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function saveBooking(env, booking) {
  await env.BOOKINGS.put("booking:" + booking.orderRef, JSON.stringify(booking));
}

// ---- access grants: one helper used by /my-access and /play ----
// A grant is stored per buyer email when the admin approves and grants
// access. sessionsAllowed is a count: 8 covers sessions 1-8 (full course),
// 1 covers session 1 only (single session). Returns null when there is no
// live grant for this email.

async function getAccessGrant(env, email) {
  if (!email) return null;
  const raw = await env.BOOKINGS.get("grant:email:" + String(email).toLowerCase());
  if (!raw) return null;
  let grant;
  try {
    grant = JSON.parse(raw);
  } catch {
    return null;
  }
  const booking = await getBooking(env, grant.orderRef);
  if (!booking || booking.status === "rejected" || !booking.accessGranted) return null;
  return { grant, booking, sessionsAllowed: booking.sessionsAllowed };
}

function grantCoversSession(access, session) {
  const n = Number(access.sessionsAllowed);
  if (!Number.isFinite(n)) return false;
  return session >= 1 && session <= n;
}

function newToken() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}

// ---- video sources ----
// VIDEO_SOURCE="repo-test" now: throwaway test clips in the repo.
// VIDEO_SOURCE="r2" later: the real videos in a private R2 bucket. When
// that switch happens, add the R2 bucket binding to wrangler.toml and set
// VIDEO_SOURCE="r2"; the code below then reads the object from the bucket
// instead of the repo. The player never sees either source directly.

function videoRepoUrl(session) {
  return "https://raw.githubusercontent.com/mahmoudahezza-max/Ai-Automation/main/videos/test/session-" + session + ".mp4";
}

async function fetchVideoBytes(env, session, request) {
  const source = String(env.VIDEO_SOURCE || "repo-test").trim();
  if (source === "r2") {
    if (!env.VIDEOS || typeof env.VIDEOS.get !== "function") {
      return { error: "r2_not_configured" };
    }
    const obj = await env.VIDEOS.get("session-" + session + ".mp4");
    if (!obj) return { error: "not_found" };
    return { body: obj.body, status: 200, contentLength: obj.size || null, contentRange: null };
  }
  const range = request.headers.get("Range");
  const upstream = await fetch(videoRepoUrl(session), range ? { headers: { Range: range } } : undefined);
  if (!upstream.ok) return { error: "not_found" };
  return {
    body: upstream.body,
    status: upstream.status,
    contentLength: upstream.headers.get("Content-Length"),
    contentRange: upstream.headers.get("Content-Range"),
  };
}

// Public view of a booking. Screenshot bytes are never included in lists;
// the admin dashboard fetches them from GET /screenshot instead.
function bookingPublicView(b, includeScreenshot) {
  const checks = b.checks || {};
  const verdict = b.aiVerdict || {};
  const view = {
    orderRef: b.orderRef,
    name: b.name,
    email: b.email,
    google: {
      sub: b.googleSub || null,
      email: b.googleEmail || b.email || null,
      name: b.googleName || null,
      verified: !!b.googleSub,
    },
    phone: b.phone,
    country: b.country || null,
    plan: b.plan,
    amount: b.amount,
    currency: b.currency,
    status: b.status,
    ai: {
      status: b.status === "pending" || b.status === "approved" ? "verified" : "mismatch",
      amountMatches: checks.amountMatches === undefined ? null : checks.amountMatches,
      receiverMatches: checks.destinationMatches === undefined ? null : checks.destinationMatches,
      dateRecent: checks.dateRecent === undefined ? null : checks.dateRecent,
      confidence: b.confidence === undefined || b.confidence === null ? null : b.confidence,
      reason: verdict.reason || "",
      amount: typeof verdict.amount === "number" ? verdict.amount : b.amount,
      currency: verdict.currency || b.currency,
      dateSeen: verdict.date_seen || null,
    },
    aiVerdict: verdict,
    confidence: b.confidence === undefined || b.confidence === null ? null : b.confidence,
    accessGranted: !!b.accessGranted,
    grantedAt: b.grantedAt || null,
    grantedBy: b.grantedBy || null,
    sessionsAllowed: b.sessionsAllowed,
    notes: b.notes || [],
    createdAt: b.createdAt,
    hasScreenshot: !!b.screenshotBase64,
    screenshot: b.screenshotBase64 ? "stored" : null,
  };
  if (includeScreenshot) {
    view.screenshotBase64 = b.screenshotBase64 || null;
    view.screenshotMimeType = b.screenshotMimeType || null;
  }
  return view;
}

// ---- course videos (published flags, admin controlled) ----

const VIDEO_TITLES = [
  { session: 1, ar: "التفعيل وإرسال الإيميلات (١)", en: "Activation and Sending Emails (Part 1)" },
  { session: 2, ar: "إرسال الإيميلات (٢)", en: "Sending Emails (Part 2)" },
  { session: 3, ar: "أتمتة السوشيال ميديا", en: "Social Media Automation" },
  { session: 4, ar: "صناعة الشات بوت وأتمتته", en: "Chatbot Creation and Automation" },
  { session: 5, ar: "المحتوى والنشر التلقائي", en: "Automated Content and Publishing" },
  { session: 6, ar: "تطوير المواقع Full-Stack", en: "Full-Stack Web Development" },
  { session: 7, ar: "ربط الدومين ورفع المشروع", en: "Domain Setup and Project Upload" },
  { session: 8, ar: "تطبيقات متقدمة + ١ مليار توكن", en: "Advanced Projects + 1 Billion Tokens" },
];

async function getVideos(env) {
  let published = {};
  try {
    const raw = await env.BOOKINGS.get("videos");
    published = (JSON.parse(raw || "{}").published) || {};
  } catch {
    published = {};
  }
  return VIDEO_TITLES.map((v) => ({
    session: v.session,
    title: v.ar,
    titleAr: v.ar,
    titleEn: v.en,
    published: published[String(v.session)] === true,
  }));
}

// ---- AI receipt check ----

function visionPrompt(env, plan, expected) {
  const destLines = [
    "Vodafone Cash number: " + (env.VODAFONE_CASH_NUMBER || ""),
    "InstaPay address: " + (env.INSTAPAY_ADDRESS || ""),
  ].join("\n");
  return [
    "You are checking a payment transfer screenshot for an online course booking.",
    "Be conservative. If anything is unclear, say so with a low confidence instead of guessing.",
    "Expected payment for the selected plan (" + plan + "): amount " + expected + " EGP.",
    "Our payment destinations are:",
    destLines,
    "Today is " + new Date().toISOString().slice(0, 10) + ". A receipt counts as recent only if its date is within the last 7 days.",
    "Look at the image and answer with JSON ONLY, no other text, no markdown fences:",
    '{ "is_transfer_receipt": true or false, "destination_matches": true or false, "amount": number or null, "currency": string or null, "date_seen": string or null, "confidence": number from 0 to 1, "reason": "one short sentence" }',
    "Rules: is_transfer_receipt is true only if the image clearly shows a completed money transfer receipt. destination_matches is true only if the recipient number or address shown clearly equals one of our destinations above. amount is the transferred amount as a number, or null if it cannot be read. date_seen is the transfer date as YYYY-MM-DD if it can be read, otherwise null. confidence is low (below 0.5) whenever any field is unclear.",
  ].join("\n");
}

function parseModelJson(text) {
  if (!text) return null;
  let cleaned = String(text).trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

function parseReceiptDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  let ms = Date.parse(s);
  if (Number.isFinite(ms)) return new Date(ms);
  const m = s.match(/(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})/);
  if (m) {
    const month = MONTHS[m[2].slice(0, 3).toLowerCase()];
    if (month !== undefined) {
      const d = new Date(Date.UTC(parseInt(m[3], 10), month, parseInt(m[1], 10)));
      if (Number.isFinite(d.getTime())) return d;
    }
  }
  return null;
}

function parseAmount(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = parseFloat(String(raw).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

async function askVision(env, prompt, mimeType, imageBase64) {
  const res = await env.AI.run(VISION_MODEL, {
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          {
            type: "image_url",
            image_url: { url: "data:" + mimeType + ";base64," + imageBase64 },
          },
        ],
      },
    ],
    temperature: 0,
    max_tokens: 500,
  });
  const text = String(res?.response || "").trim();
  if (!text) throw new Error("Workers AI returned no text");
  return text;
}

// ---- routes ----

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    const url = new URL(request.url);

    // GET /config (public, no auth). EGP amounts only, never USD, never the tier rule.
    if (url.pathname === "/config" && request.method === "GET") {
      const vodafone = String(env.VODAFONE_CASH_NUMBER || "").trim() || null;
      const instapayRaw = String(env.INSTAPAY_ADDRESS || "").trim();
      const instapay = instapayRaw && instapayRaw !== "TBD" ? instapayRaw : null;
      const pricing = egpPrices(env);
      if (!pricing || !vodafone || !instapay) {
        return json({
          configured: false,
          currency: "EGP",
          country: null,
          plans: [],
          payment: { vodafoneCash: vodafone, instapay },
        });
      }
      const countryParam = (url.searchParams.get("country") || "").trim();
      const code = resolveCountryCode(countryParam, request);
      const table = pricing[tierForCountry(code)];
      let plans = [
        { id: "full", name: "Full course", sessions: pricing.sessions, price: table.full, priceEgp: table.full },
        { id: "single", name: "Single session", sessions: 1, price: table.single, priceEgp: table.single },
      ];
      const planParam = (url.searchParams.get("plan") || "").trim();
      if (planParam === "full" || planParam === "single") {
        plans = plans.filter((p) => p.id === planParam);
      }
      if (!countryParam) {
        // No country given yet: do not show any price. A country that was
        // given but could not be recognised still gets a price, on the
        // strong tier, because tierForCountry defaults unknown to strong.
        plans = plans.map((p) => ({ id: p.id, name: p.name, sessions: p.sessions, price: null, priceEgp: null }));
      }
      return json({
        configured: true,
        currency: "EGP",
        country: code,
        plans,
        payment: { vodafoneCash: vodafone, instapay },
      });
    }

    // POST /upload (Google ID token required)
    if (url.pathname === "/upload" && request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ ok: false, reason: "bad_json" }, 400);
      }

      // Booking requires a verified Google account. The token is checked
      // BEFORE any rate-limit counter or AI call, so a rejected request
      // costs the visitor no upload attempt.
      const profile = await authProfile(request);
      if (!profile || !profile.email) {
        return json({ ok: false, reason: "unauthorized" }, 401);
      }

      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const phone = String(body.phone || "").replace(/\D/g, "");
      const countryRaw = String(body.country || "").trim();
      const plan = String(body.plan || "").trim();
      const mimeType = String(body.mimeType || "").trim();
      const imageBase64 = String(body.imageBase64 || "").trim();
      const sessionId = String(body.sessionId || "").trim();

      if (!name || !EMAIL_RE.test(email) || phone.length < 8 || phone.length > 15) {
        return json({ ok: false, reason: "missing_fields" }, 400);
      }
      if (!countryRaw) {
        return json({ ok: false, reason: "missing_fields" }, 400);
      }
      if (plan !== "full" && plan !== "single") {
        return json({ ok: false, reason: "bad_plan" }, 400);
      }
      if (!sessionId) {
        return json({ ok: false, reason: "missing_fields" }, 400);
      }
      if (!isConfigured(env)) {
        return json({ ok: false, reason: "not_configured" }, 503);
      }

      // Validate mime type and size BEFORE calling the model.
      if (mimeType !== "image/png" && mimeType !== "image/jpeg") {
        return json({ ok: false, reason: "bad_mime" }, 400);
      }
      const approxBytes = Math.floor((imageBase64.length * 3) / 4);
      if (!imageBase64 || approxBytes > MAX_UPLOAD_BYTES) {
        return json({ ok: false, reason: "too_large" }, 400);
      }

      // Rate limits: per IP (max 10 uploads per hour) and per session (max 3 attempts).
      const ip = clientIp(request);
      const hourKey = "ratelimit:ip:" + ip + ":" + new Date().toISOString().slice(0, 13);
      const ipCount = parseInt((await env.LIMITS.get(hourKey)) || "0", 10) || 0;
      if (ipCount >= MAX_UPLOADS_PER_IP_PER_HOUR) {
        return json({ ok: false, reason: "rate_limited" }, 429);
      }
      const sessionKey = "attempts:" + sessionId;
      const sessionCount = parseInt((await env.LIMITS.get(sessionKey)) || "0", 10) || 0;
      const attemptsLeft = Math.max(0, MAX_ATTEMPTS_PER_SESSION - sessionCount);
      if (attemptsLeft <= 0) {
        return json({ ok: false, reason: "too_many_attempts", attemptsLeft: 0 }, 429);
      }
      await env.LIMITS.put(hourKey, String(ipCount + 1), { expirationTtl: 3600 });
      await env.LIMITS.put(sessionKey, String(sessionCount + 1), { expirationTtl: 86400 });
      const attemptsLeftAfter = Math.max(0, MAX_ATTEMPTS_PER_SESSION - (sessionCount + 1));

      // Expected amount in EGP, from the visitor's country tier and plan.
      const pricing = egpPrices(env);
      const countryCode = resolveCountryCode(countryRaw, request);
      const tier = tierForCountry(countryCode);
      const expected = pricing ? pricing[tier][plan] : null;
      if (expected === null || expected === undefined) {
        return json({ ok: false, reason: "not_configured" }, 503);
      }

      // AI vision check.
      let verdict = null;
      try {
        const rawText = await askVision(env, visionPrompt(env, plan, expected), mimeType, imageBase64);
        verdict = parseModelJson(rawText);
      } catch (e) {
        console.error("AI vision error:", e && e.message ? e.message : String(e));
        await audit(env, "upload_ai_error", "session:" + sessionId, null, { plan, googleEmail: profile.email }, "AI check failed");
        return json({ ok: false, reason: "ai_error", attemptsLeft: attemptsLeftAfter }, 502);
      }
      if (!verdict) {
        verdict = {
          is_transfer_receipt: false,
          destination_matches: false,
          amount: null,
          currency: null,
          date_seen: null,
          confidence: 0.2,
          reason: "The image could not be read as a receipt.",
        };
      }

      // Server-side cross-checks. The client never decides.
      const confidence = typeof verdict.confidence === "number" ? verdict.confidence : 0;
      const seenAmount = parseAmount(verdict.amount);
      const amountMatches = seenAmount !== null && Math.abs(seenAmount - expected) < 0.01;
      const receiptDate = parseReceiptDate(verdict.date_seen);
      const nowMs = Date.now();
      const dateRecent =
        receiptDate !== null &&
        receiptDate.getTime() <= nowMs + 24 * 60 * 60 * 1000 &&
        receiptDate.getTime() >= nowMs - RECEIPT_MAX_AGE_MS;

      let failReason = null;
      if (verdict.is_transfer_receipt !== true) failReason = "not_receipt";
      else if (verdict.destination_matches !== true) failReason = "destination_mismatch";
      else if (!amountMatches) failReason = "amount_mismatch";
      else if (!dateRecent) failReason = "date_old";
      else if (confidence < CONFIDENCE_THRESHOLD) failReason = "low_confidence";

      const orderRef = await nextOrderRef(env);
      const passed = failReason === null;
      const booking = {
        orderRef,
        name,
        // The booking email is the VERIFIED Google email, never the typed
        // text: /grant keys access by this email, and /my-access looks it
        // up by the signed-in Google account, so the two must match.
        email: profile.email,
        submittedEmail: email,
        googleSub: profile.sub,
        googleEmail: profile.email,
        googleName: profile.name || "",
        phone,
        country: countryRaw,
        countryCode,
        plan,
        amount: expected,
        currency: "EGP",
        status: passed ? "pending" : "failed_check",
        aiVerdict: verdict,
        confidence,
        checks: {
          isTransferReceipt: verdict.is_transfer_receipt === true,
          destinationMatches: verdict.destination_matches === true,
          amountMatches,
          dateRecent,
        },
        failReason,
        accessGranted: false,
        grantedAt: null,
        grantedBy: null,
        sessionsAllowed: sessionsForPlan(plan),
        notes: [],
        screenshotBase64: imageBase64,
        screenshotMimeType: mimeType,
        createdAt: nowIso(),
      };
      await saveBooking(env, booking);
      await audit(
        env,
        passed ? "upload_verified" : "upload_failed_check",
        "session:" + sessionId,
        orderRef,
        { plan, confidence, failReason, amountSeen: seenAmount, dateSeen: verdict.date_seen || null, googleEmail: profile.email },
        passed ? "receipt verified, confidence " + confidence : "receipt check failed: " + failReason
      );

      if (!passed) {
        return json({ ok: false, reason: failReason, attemptsLeft: attemptsLeftAfter });
      }
      return json({ ok: true, orderRef, message: "تم استلام التحويل، سيتم الرد عليك" });
    }

    // GET /bookings (admin only)
    if (url.pathname === "/bookings" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);

      const orderRef = (url.searchParams.get("orderRef") || "").trim();
      if (orderRef) {
        const booking = await getBooking(env, orderRef);
        if (!booking) return json({ error: "not_found" }, 404);
        return json({ booking: bookingPublicView(booking, true) });
      }

      const status = (url.searchParams.get("status") || "").trim();
      const out = [];
      let cursor;
      do {
        const page = await env.BOOKINGS.list({ prefix: "booking:", cursor, limit: 1000 });
        for (const k of page.keys) {
          const raw = await env.BOOKINGS.get(k.name);
          if (!raw) continue;
          try {
            const b = JSON.parse(raw);
            if (status && b.status !== status) continue;
            out.push(bookingPublicView(b, false));
          } catch {
            /* skip bad record */
          }
        }
        cursor = page.cursor;
      } while (cursor);
      out.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      return json({ bookings: out, count: out.length });
    }

    // POST /approve (admin only)
    if (url.pathname === "/approve" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const orderRef = String(body.orderRef || "").trim();
      if (!orderRef) return json({ error: "missing_fields" }, 400);
      const booking = await getBooking(env, orderRef);
      if (!booking) return json({ error: "not_found" }, 404);
      booking.status = "approved";
      booking.approvedAt = nowIso();
      booking.approvedBy = profile.email;
      await saveBooking(env, booking);
      await audit(env, "approve", profile.email, orderRef, { status: "approved" }, "booking approved");
      return json({ ok: true, booking: bookingPublicView(booking, false) });
    }

    // POST /reject (admin only)
    if (url.pathname === "/reject" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const orderRef = String(body.orderRef || "").trim();
      const reason = String(body.reason || "").trim();
      if (!orderRef) return json({ error: "missing_fields" }, 400);
      const booking = await getBooking(env, orderRef);
      if (!booking) return json({ error: "not_found" }, 404);
      booking.status = "rejected";
      booking.rejectionReason = reason;
      booking.rejectedAt = nowIso();
      booking.rejectedBy = profile.email;
      await saveBooking(env, booking);
      await audit(env, "reject", profile.email, orderRef, { reason }, "booking rejected");
      return json({ ok: true, booking: bookingPublicView(booking, false) });
    }

    // POST /grant (admin only)
    if (url.pathname === "/grant" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const orderRef = String(body.orderRef || "").trim();
      if (!orderRef) return json({ error: "missing_fields" }, 400);
      const booking = await getBooking(env, orderRef);
      if (!booking) return json({ error: "not_found" }, 404);
      if (booking.status === "rejected") {
        return json({ error: "booking_rejected" }, 409);
      }
      booking.accessGranted = true;
      booking.grantedAt = nowIso();
      booking.grantedBy = profile.email;
      await saveBooking(env, booking);
      await env.BOOKINGS.put(
        "grant:email:" + booking.email.toLowerCase(),
        JSON.stringify({
          orderRef,
          email: booking.email,
          googleSub: booking.googleSub || null,
          plan: booking.plan,
          sessionsAllowed: booking.sessionsAllowed,
          grantedAt: booking.grantedAt,
          grantedBy: booking.grantedBy,
        })
      );
      await audit(env, "grant", profile.email, orderRef, { sessionsAllowed: booking.sessionsAllowed }, "course access granted");
      return json({ ok: true, booking: bookingPublicView(booking, false) });
    }

    // POST /notes (admin only)
    if (url.pathname === "/notes" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const orderRef = String(body.orderRef || "").trim();
      const note = String(body.note || "").trim();
      if (!orderRef || !note) return json({ error: "missing_fields" }, 400);
      if (note.length > 1000) return json({ error: "too_long" }, 400);
      const booking = await getBooking(env, orderRef);
      if (!booking) return json({ error: "not_found" }, 404);
      booking.notes = booking.notes || [];
      booking.notes.push({ text: note, ts: nowIso(), by: profile.email });
      await saveBooking(env, booking);
      await audit(env, "note", profile.email, orderRef, {}, "note added");
      return json({ ok: true, booking: bookingPublicView(booking, false) });
    }

    // GET /videos (admin only)
    if (url.pathname === "/videos" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const videos = await getVideos(env);
      return json({ videos });
    }

    // POST /videos (admin only): toggle a session's published flag.
    if (url.pathname === "/videos" && request.method === "POST") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "bad_json" }, 400);
      }
      const session = parseInt(String(body.session || ""), 10);
      const published = body.published === true;
      if (!Number.isFinite(session) || session < 1 || session > 8) {
        return json({ error: "bad_session" }, 400);
      }
      let doc = { published: {} };
      try {
        doc = JSON.parse((await env.BOOKINGS.get("videos")) || "{}") || doc;
        if (!doc.published || typeof doc.published !== "object") doc.published = {};
      } catch {
        doc = { published: {} };
      }
      doc.published[String(session)] = published;
      await env.BOOKINGS.put("videos", JSON.stringify(doc));
      await audit(env, "video_publish", profile.email, null, { session, published }, "session " + session + (published ? " published" : " unpublished"));
      const videos = await getVideos(env);
      return json({ ok: true, session, published, videos });
    }

    // GET /screenshot (admin only): the stored receipt image bytes, never a public URL.
    if (url.pathname === "/screenshot" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const orderRef = (url.searchParams.get("orderRef") || "").trim();
      if (!orderRef) return json({ error: "missing_fields" }, 400);
      const booking = await getBooking(env, orderRef);
      if (!booking || !booking.screenshotBase64) return json({ error: "not_found" }, 404);
      let bytes;
      try {
        bytes = base64ToBytes(booking.screenshotBase64);
      } catch {
        return json({ error: "bad_image" }, 500);
      }
      return new Response(bytes, {
        status: 200,
        headers: {
          "Content-Type": booking.screenshotMimeType || "image/png",
          "Cache-Control": "no-store",
          ...corsHeaders(),
        },
      });
    }

    // GET /audit (admin only)
    if (url.pathname === "/audit" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (profile.email.toLowerCase() !== ADMIN_EMAIL) return json({ error: "forbidden" }, 403);
      const out = [];
      let cursor;
      do {
        const page = await env.BOOKINGS.list({ prefix: "audit:", cursor, limit: 1000 });
        for (const k of page.keys) {
          const raw = await env.BOOKINGS.get(k.name);
          if (!raw) continue;
          try {
            out.push(JSON.parse(raw));
          } catch {
            /* skip bad record */
          }
        }
        cursor = page.cursor;
      } while (cursor);
      out.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
      const entries = out.slice(0, 200);
      return json({ audit: entries, entries, count: out.length });
    }

    // GET /play (any signed-in Google account, grant required)
    if (url.pathname === "/play" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      const session = parseInt(url.searchParams.get("session") || "", 10);
      if (!Number.isFinite(session) || session < 1 || session > 8) {
        return json({ error: "bad_session" }, 400);
      }
      const access = await getAccessGrant(env, profile.email);
      if (!access || !grantCoversSession(access, session)) {
        return json({ error: "no_grant" }, 403);
      }
      const token = newToken();
      await env.BOOKINGS.put(
        "play:" + token,
        JSON.stringify({ email: profile.email.toLowerCase(), session }),
        { expirationTtl: 300 }
      );
      const origin = new URL(request.url).origin;
      return json({
        url: origin + "/stream?session=" + session + "&token=" + token,
        expiresIn: 300,
      });
    }

    // GET /stream (no Google token needed: the one-time token IS the auth)
    if (url.pathname === "/stream" && request.method === "GET") {
      const session = parseInt(url.searchParams.get("session") || "", 10);
      const token = (url.searchParams.get("token") || "").trim();
      if (!Number.isFinite(session) || session < 1 || session > 8 || !token) {
        return json({ error: "forbidden" }, 403);
      }
      const raw = await env.BOOKINGS.get("play:" + token);
      if (!raw) return json({ error: "forbidden" }, 403);
      let ticket;
      try {
        ticket = JSON.parse(raw);
      } catch {
        return json({ error: "forbidden" }, 403);
      }
      if (!ticket || ticket.session !== session || !ticket.email) {
        return json({ error: "forbidden" }, 403);
      }
      let video;
      try {
        video = await fetchVideoBytes(env, session, request);
      } catch (e) {
        console.error("video fetch error:", e && e.message ? e.message : String(e));
        return json({ error: "upstream_error" }, 502);
      }
      if (!video || video.error === "not_found") return json({ error: "not_found" }, 404);
      if (video.error === "r2_not_configured") return json({ error: "not_configured" }, 503);
      const headers = new Headers({
        "Content-Type": "video/mp4",
        "Cache-Control": "no-store",
        "Content-Disposition": "inline",
        "Accept-Ranges": "bytes",
        ...corsHeaders(),
      });
      if (video.contentLength) headers.set("Content-Length", String(video.contentLength));
      if (video.contentRange) headers.set("Content-Range", video.contentRange);
      return new Response(video.body, { status: video.status || 200, headers });
    }

    // GET /my-access (any signed-in Google account)
    if (url.pathname === "/my-access" && request.method === "GET") {
      const profile = await authProfile(request);
      if (!profile) return json({ error: "unauthorized" }, 401);
      if (!profile.email) return json({ hasAccess: false });
      const access = await getAccessGrant(env, profile.email);
      if (!access) return json({ hasAccess: false });
      return json({
        hasAccess: true,
        orderRef: access.grant.orderRef,
        plan: access.booking.plan,
        sessionsAllowed: access.sessionsAllowed,
        grantedAt: access.booking.grantedAt,
        name: profile.name || "",
      });
    }

    return json({ error: "not_found" }, 404);
  },
};
