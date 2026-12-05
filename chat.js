"use strict";

/* Atmatek booking chat widget.
   The widget builds its own panel DOM on load and talks to the Worker
   below for prices, payment details and receipt verification.
   Prices and payment numbers come ONLY from GET /config, never from this file.
   Flow: country first, then plan choice, only then any price, and the price
   shown is the final EGP amount only. No foreign-currency value is ever
   shown or stored here.
   If the Worker is not deployed yet, the widget falls back to WhatsApp.
*/

const WORKER_URL = "https://ai-automation-chat.shipopt-calc.workers.dev";
const WHATSAPP_URL = "https://wa.me/201143696699";
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_UPLOAD_ATTEMPTS = 3;
const PHONE_MIN_DIGITS = 8;
const PHONE_MAX_DIGITS = 15;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const GOOGLE_CLIENT_ID = "479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com";
/* The admin's Google account: only this email ever sees a dashboard button,
   in the chat and on the landing page. The real gate is server-side (the
   Worker only serves bookings to this account); this is just the UI. */
const ADMIN_EMAIL = "mahmoudahezza@gmail.com";
const TOKEN_KEY = "ai_automation_google_token";
const GSI_SCRIPT_URL = "https://accounts.google.com/gsi/client";

const STRINGS = {
  ar: {
    title: "مساعد الحجز",
    online: "متصل الآن",
    close: "إغلاق",
    send: "إرسال",
    placeholder: "اكتب رسالتك",
    greeting:
      "أهلاً بيك في كورس أتمتك، أنا مساعد الحجز، هساعدك تحجز مكانك في دقيقتين.",
    askWhat: "تحب تعمل إيه؟",
    book: "احجز مكانك",
    curriculum: "المنهج",
    question: "عندي سؤال",
    loadingPlans: "بجهز لك تفاصيل الحجز",
    askCountry: "من أي دولة؟",
    otherCountry: "دولة أخرى",
    typeCountry: "اكتب اسم دولتك لو سمحت.",
    priceTitle: "تفاصيل الحجز",
    egp: "جنيه",
    fullPlan: "الكورس كامل",
    fullPlanSub: "جلسات",
    singlePlan: "جلسة منفردة",
    singlePlanSub: "جلسة واحدة",
    bonusesTitle: "هدايا الحجز",
    bonus1: "متابعة نتايجك طول الشهر",
    bonus2: "أدوات مشابهة مستقبلاً مع شرح تشغيلها",
    payTitle: "حوّل على أحد الرقمين",
    vodafone: "فودافون كاش",
    instapay: "انستا باي",
    continueBtn: "تمام، كمّل",
    askName: "اسمك بالكامل؟",
    askEmail: "إيميلك؟",
    askPhone: "رقم الواتساب؟",
    invalidName: "اكتب اسمك بالكامل لو سمحت.",
    invalidEmail: "الإيميل مش مظبوط، اكتبه تاني لو سمحت.",
    invalidPhone: "رقم الواتساب لازم يكون أرقام بس، من 8 لـ 15 رقم.",
    pickPlan: "اختار الباقة اللي تناسبك:",
    summaryTitle: "ملخص الحجز",
    nameLabel: "الاسم",
    emailLabel: "الإيميل",
    phoneLabel: "الواتساب",
    planLabel: "الباقة",
    amountLabel: "المبلغ",
    uploadTitle: "حوّل المبلغ وارفع سكرين شوت التحويل هنا",
    dropText: "اسحب الصورة أو اضغط للرفع",
    dropHint: "PNG / JPG، حد أقصى 8MB",
    invalidFile: "الصورة لازم تكون PNG أو JPG وحجمها أقل من 8MB.",
    sendReceipt: "ابعت الإيصال",
    uploading: "بيتم رفع الصورة",
    checking: "بتحقق من الصورة بالذكاء الاصطناعي",
    checkAmount: "المبلغ",
    checkRef: "الرقم المرجعي",
    checkDate: "التاريخ",
    pendingTitle: "سيتم الرد عليك",
    pendingBody: "بنراجع التحويل، وبعدها بيتفتح لك الكورس.",
    orderLabel: "طلب",
    openChat: "المحادثة مفتوحة، هتوصلك رسالة على واتساب.",
    failTitle: "الصورة مش واضحة كفاية",
    failBody:
      "ارفع سكرين شوت أوضح للتحويل، وتأكد إن المبلغ والرقم المرجعي والتاريخ باينين، أو كلمنا على واتساب وهنساعدك.",
    tryAgain: "ارفع صورة تانية",
    attemptsLeft: "محاولات متبقية",
    noAttempts: "خلصت محاولات الرفع، كلمنا على واتساب وهنكمّل معاك الحجز.",
    whatsappFallback:
      "الحجز متاح على واتساب، كلمنا وهنحجز لك مكانك ونبعت لك كل التفاصيل.",
    whatsappBtn: "كلم الدعم على واتساب",
    networkError: "حصلت مشكلة في الاتصال، جرّب تاني أو كلمنا على واتساب.",
    qTopics: "اختار الموضوع اللي عايز تسأل عنه:",
    qPlans: "الخطط والأسعار",
    qPlansA:
      "فيه باقتين، الكورس كامل 8 جلسات، أو جلسة منفردة، والأسعار بتظهر لما تدوس احجز مكانك.",
    qPay: "طرق الدفع",
    qPayA:
      "الدفع بفودافون كاش أو انستا باي، وبتحوّل بره الشات وبعدين بترفع سكرين شوت التحويل هنا.",
    qRefund: "سياسة الاسترداد",
    qRefundA:
      "لو حصلت مشكلة في الحجز أو التحويل، كلمنا على واتساب وهنراجع معاك ونحلها.",
    qTeacher: "مين المدرب؟",
    qTeacherA: "الكورس مع المهندس محمود حزه.",
    qOther: "عندي سؤال تاني",
    qOtherA: "لأي سؤال تاني، كلمنا على واتساب وهنرد عليك.",
    backToStart: "رجوع",
    amountMismatch: "المبلغ في الإيصال مش مطابق للباقة اللي اخترتها.",
    destinationMismatch: "التحويل مش موجّه لرقم الدفع بتاعنا.",
    notReceipt: "الصورة دي مش باين إنها إيصال تحويل.",
    dateOld: "تاريخ التحويل مش قريب، لازم يكون تحويل جديد.",
    lowConfidence: "الذكاء الاصطناعي مش متأكد من الصورة، جرّب سكرين شوت أوضح من تطبيق الدفع نفسه.",
    signinTitle: "سجّل دخولك بجوجل عشان تحجز",
    signinBody: "الحجز مربوط بحساب جوجل بتاعك، عشان بعد الموافقة يتفتح لك الكورس على نفس الحساب.",
    signinFailed: "تعذّر تحميل زر جوجل، جرّب تاني أو كلمنا على واتساب.",
    retrySignin: "إعادة المحاولة",
    signedInAs: "مسجّل دخولك بحساب جوجل",
    signOut: "تسجيل الخروج",
    adminDashboard: "لوحة التحكم",
    signedOut: "تم تسجيل الخروج.",
    signinNeeded: "انتهت جلسة جوجل، سجّل دخولك تاني عشان نكمّل الحجز.",
    prefilledDetails: "هستخدم الاسم والإيميل بتوع حساب جوجل بتاعك في الحجز:",
  },
  en: {
    title: "Booking Assistant",
    online: "Online now",
    close: "Close",
    send: "Send",
    placeholder: "Type your message",
    greeting:
      "Welcome to the Atmatek course, I am the booking assistant, and I will help you book your seat in two minutes.",
    askWhat: "What would you like to do?",
    book: "Book your seat",
    curriculum: "Curriculum",
    question: "I have a question",
    loadingPlans: "Getting the booking details ready",
    askCountry: "Which country are you from?",
    otherCountry: "Another country",
    typeCountry: "Please type your country name.",
    priceTitle: "Booking details",
    egp: "EGP",
    fullPlan: "Full course",
    fullPlanSub: "sessions",
    singlePlan: "Single session",
    singlePlanSub: "One session",
    bonusesTitle: "Booking bonuses",
    bonus1: "Follow-up on your results all month long",
    bonus2: "Similar tools in the future, with setup tutorials",
    payTitle: "Send the payment to one of these",
    vodafone: "Vodafone Cash",
    instapay: "InstaPay",
    continueBtn: "OK, continue",
    askName: "What is your full name?",
    askEmail: "What is your email?",
    askPhone: "What is your WhatsApp number?",
    invalidName: "Please type your full name.",
    invalidEmail: "That email does not look right, please type it again.",
    invalidPhone: "The WhatsApp number must be digits only, from 8 to 15 digits.",
    pickPlan: "Pick the plan that suits you:",
    summaryTitle: "Booking summary",
    nameLabel: "Name",
    emailLabel: "Email",
    phoneLabel: "WhatsApp",
    planLabel: "Plan",
    amountLabel: "Amount",
    uploadTitle: "Send the payment, then upload the transfer screenshot here",
    dropText: "Drag the image here or tap to upload",
    dropHint: "PNG / JPG, max 8MB",
    invalidFile: "The image must be PNG or JPG and smaller than 8MB.",
    sendReceipt: "Send the receipt",
    uploading: "Uploading the image",
    checking: "Checking the image with AI",
    checkAmount: "Amount",
    checkRef: "Reference number",
    checkDate: "Date",
    pendingTitle: "We will get back to you",
    pendingBody: "We are reviewing the transfer, then the course opens for you.",
    orderLabel: "Order",
    openChat: "This chat stays open, and you will get a WhatsApp message.",
    failTitle: "The image is not clear enough",
    failBody:
      "Upload a clearer screenshot of the transfer, and make sure the amount, the reference number and the date are visible, or message us on WhatsApp and we will help you.",
    tryAgain: "Upload another image",
    attemptsLeft: "Attempts left",
    noAttempts: "You used all upload attempts, message us on WhatsApp and we will finish the booking with you.",
    whatsappFallback:
      "Booking is available on WhatsApp, message us and we will book your seat and send you all the details.",
    whatsappBtn: "Chat with support on WhatsApp",
    networkError: "Something went wrong with the connection, try again or message us on WhatsApp.",
    qTopics: "Pick the topic you want to ask about:",
    qPlans: "Plans and prices",
    qPlansA:
      "There are two plans, the full course with 8 sessions, or a single session, and prices appear when you tap Book your seat.",
    qPay: "Payment methods",
    qPayA:
      "Pay with Vodafone Cash or InstaPay, you send the payment outside the chat, then upload the transfer screenshot here.",
    qRefund: "Refund policy",
    qRefundA:
      "If anything goes wrong with the booking or the transfer, message us on WhatsApp and we will review it with you and fix it.",
    qTeacher: "Who is the instructor?",
    qTeacherA: "The course is taught by Eng. Mahmoud Hezza.",
    qOther: "I have another question",
    qOtherA: "For any other question, message us on WhatsApp and we will answer you.",
    backToStart: "Back",
    amountMismatch: "The amount on the receipt does not match the plan you picked.",
    destinationMismatch: "The transfer was not sent to our payment number.",
    notReceipt: "This image does not look like a transfer receipt.",
    dateOld: "The transfer date is not recent, it must be a new transfer.",
    lowConfidence: "The AI could not verify the image confidently, try a clearer screenshot from the payment app itself.",
    signinTitle: "Sign in with Google to book",
    signinBody: "Your booking is tied to your Google account, so after approval the course opens on that same account.",
    signinFailed: "Could not load the Google button, try again or message us on WhatsApp.",
    retrySignin: "Try again",
    signedInAs: "Signed in with Google",
    signOut: "Sign out",
    adminDashboard: "Dashboard",
    signedOut: "Signed out.",
    signinNeeded: "Your Google session expired, sign in again to continue the booking.",
    prefilledDetails: "I will use the name and email from your Google account for this booking:",
  },
};

function lang() {
  const l = (document.documentElement.lang || "").toLowerCase();
  return l.indexOf("ar") === 0 ? "ar" : "en";
}

function t(key) {
  const pack = STRINGS[lang()] || STRINGS.en;
  return pack[key] || STRINGS.en[key] || key;
}

/* ---------- state ---------- */

const state = {
  open: false,
  greeted: false,
  step: "idle",
  config: null,
  sessionId: makeSessionId(),
  country: "",
  countryLabel: "",
  name: "",
  email: "",
  phone: "",
  planId: "",
  attemptsUsed: 0,
  file: null,
  fileDataUrl: "",
  googleToken: "",
  googleName: "",
  googleEmail: "",
  googleSub: "",
};

/* Countries offered as quick replies. The widget sends the ISO code (or the
   typed name for "another country") to the Worker, which decides the price
   tier internally. No price is ever attached to a country here. */
const COUNTRIES = [
  { code: "EG", ar: "مصر", en: "Egypt" },
  { code: "SA", ar: "السعودية", en: "Saudi Arabia" },
  { code: "AE", ar: "الإمارات", en: "UAE" },
  { code: "KW", ar: "الكويت", en: "Kuwait" },
  { code: "QA", ar: "قطر", en: "Qatar" },
  { code: "BH", ar: "البحرين", en: "Bahrain" },
  { code: "OM", ar: "عمان", en: "Oman" },
  { code: "JO", ar: "الأردن", en: "Jordan" },
  { code: "PS", ar: "فلسطين", en: "Palestine" },
  { code: "LB", ar: "لبنان", en: "Lebanon" },
  { code: "IQ", ar: "العراق", en: "Iraq" },
  { code: "SY", ar: "سوريا", en: "Syria" },
  { code: "YE", ar: "اليمن", en: "Yemen" },
  { code: "SD", ar: "السودان", en: "Sudan" },
  { code: "LY", ar: "ليبيا", en: "Libya" },
  { code: "TN", ar: "تونس", en: "Tunisia" },
  { code: "DZ", ar: "الجزائر", en: "Algeria" },
  { code: "MA", ar: "المغرب", en: "Morocco" },
  { code: "TR", ar: "تركيا", en: "Turkey" },
  { code: "US", ar: "أمريكا", en: "USA" },
  { code: "GB", ar: "بريطانيا", en: "UK" },
  { code: "DE", ar: "ألمانيا", en: "Germany" },
  { code: "FR", ar: "فرنسا", en: "France" },
  { code: "CA", ar: "كندا", en: "Canada" },
  { code: "IN", ar: "الهند", en: "India" },
  { code: "PK", ar: "باكستان", en: "Pakistan" },
];

function countryLabel(code) {
  for (let i = 0; i < COUNTRIES.length; i++) {
    if (COUNTRIES[i].code === code) return lang() === "ar" ? COUNTRIES[i].ar : COUNTRIES[i].en;
  }
  return code;
}

function makeSessionId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  } catch (e) {
    /* fall through to the fallback below */
  }
  return "s-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 1000000).toString(36);
}

/* ---------- Google sign-in (Identity Services) ----------
   Booking requires a Google sign-in BEFORE the booking flow, so every
   booking is tied to a verified Google account. The ID token is sent
   with the /upload request (Authorization: Bearer) and the Worker
   verifies it with the same JWKS check the admin and buyer pages use.
   The token lives under the same localStorage key the admin and buyer
   pages use, so one sign-in works across the site. The client only
   decodes the token payload to display and prefill the profile; the
   Worker is the one that verifies the signature. */

function decodeTokenPayload(tok) {
  try {
    const parts = tok.split(".");
    if (parts.length !== 3) return null;
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    return JSON.parse(atob(b64));
  } catch (e) {
    return null;
  }
}

function readSavedGoogleToken() {
  try {
    const saved = localStorage.getItem(TOKEN_KEY) || "";
    if (!saved) return "";
    const payload = decodeTokenPayload(saved);
    if (payload && payload.exp && payload.exp * 1000 > Date.now()) return saved;
  } catch (e) {
    /* fall through: no usable saved token */
  }
  return "";
}

function setGoogleIdentity(idToken) {
  const payload = decodeTokenPayload(idToken);
  if (!payload || !payload.sub) return false;
  state.googleToken = idToken;
  state.googleSub = payload.sub || "";
  state.googleName = payload.name || "";
  state.googleEmail = payload.email || "";
  try {
    localStorage.setItem(TOKEN_KEY, idToken);
  } catch (e) {
    /* storage unavailable: the token still works for this visit */
  }
  /* Let the landing page know the auth state changed, so it can show or
     hide the admin dashboard button without a reload. */
  window.dispatchEvent(new Event("aia-auth-changed"));
  return true;
}

function restoreGoogleIdentity() {
  const saved = readSavedGoogleToken();
  if (!saved) return false;
  return setGoogleIdentity(saved);
}

function clearGoogleIdentity() {
  state.googleToken = "";
  state.googleSub = "";
  state.googleName = "";
  state.googleEmail = "";
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch (e) {
    /* ignore */
  }
  window.dispatchEvent(new Event("aia-auth-changed"));
  try {
    if (window.google && google.accounts && google.accounts.id) {
      google.accounts.id.disableAutoSelect();
    }
  } catch (e) {
    /* ignore */
  }
}

/* The landing page does not load the Google Identity Services script,
   so the widget loads it itself on demand. */
let gsiLoadPromise = null;

function loadGsi() {
  if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;
  gsiLoadPromise = new Promise(function (resolve, reject) {
    const s = document.createElement("script");
    s.src = GSI_SCRIPT_URL;
    s.async = true;
    s.defer = true;
    s.onload = function () {
      resolve();
    };
    s.onerror = function () {
      gsiLoadPromise = null;
      reject(new Error("gsi load failed"));
    };
    document.head.appendChild(s);
  });
  return gsiLoadPromise;
}

function showSignedInCard() {
  const card = el("div", "aia-card");
  card.appendChild(el("h3", null, t("signedInAs")));
  const who = el("div", "aia-summary-row");
  who.appendChild(el("span", null, t("nameLabel")));
  who.appendChild(el("span", null, state.googleName || state.googleEmail));
  card.appendChild(who);
  const mail = el("div", "aia-summary-row");
  mail.appendChild(el("span", null, t("emailLabel")));
  mail.appendChild(el("span", null, state.googleEmail));
  card.appendChild(mail);
  /* Admin only: a dashboard button inside the chat, shown only when the
     signed-in Google account is the admin account. */
  if (state.googleEmail === ADMIN_EMAIL) {
    const dash = el("a", "aia-ocean-btn", t("adminDashboard"));
    dash.href = "admin.html";
    dash.target = "_blank";
    dash.rel = "noopener";
    dash.style.textAlign = "center";
    dash.style.textDecoration = "none";
    card.appendChild(dash);
  }
  const out = el("button", "aia-ocean-btn", t("signOut"));
  out.type = "button";
  out.addEventListener("click", function () {
    clearGoogleIdentity();
    addBotText(t("signedOut"));
    showGreeting();
  });
  card.appendChild(out);
  addBotCard(card);
}

function onGoogleSignIn(resp) {
  if (!resp || !resp.credential || !setGoogleIdentity(resp.credential)) {
    addBotText(t("signinFailed"));
    return;
  }
  showSignedInCard();
  if (state.file && state.fileDataUrl && state.planId) {
    /* The token expired mid-upload: go back to the upload step with the
       receipt still attached, instead of restarting the booking. */
    showUpload();
    return;
  }
  startBookingFlow();
}

function showSignIn() {
  state.step = "signin";
  setQuick([]);
  addBotText(t("signinTitle"));
  addBotText(t("signinBody"));
  const card = el("div", "aia-card");
  card.style.textAlign = "center";
  const btnWrap = el("div");
  btnWrap.style.display = "flex";
  btnWrap.style.justifyContent = "center";
  card.appendChild(btnWrap);
  addBotCard(card);
  setQuick([
    { label: t("retrySignin"), onClick: showSignIn },
    { label: t("backToStart"), onClick: showGreeting },
  ]);
  loadGsi()
    .then(function () {
      google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleSignIn });
      google.accounts.id.renderButton(btnWrap, { theme: "outline", size: "large", text: "signin_with", width: 280, locale: lang() });
      /* The button renders asynchronously and grows the card after the
         initial scroll, so scroll again to keep it fully visible above
         the quick-reply row instead of clipped below the fold. The
         iframe loads after renderButton returns, so re-scroll twice
         on a short delay to catch its final height. */
      scrollDown();
      setTimeout(scrollDown, 300);
      setTimeout(scrollDown, 900);
      /* If the visitor already has an active Google session in this
         browser, Identity Services may sign them in with one tap. The
         button above stays as the fallback either way. */
      try {
        google.accounts.id.prompt();
      } catch (e) {
        /* One Tap unavailable: the button is enough */
      }
    })
    .catch(function () {
      addBotText(t("signinFailed"));
    });
}

/* ---------- DOM helpers ---------- */

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}

function svgIcon(paths, viewBox) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", viewBox || "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  paths.forEach(function (d) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", d);
    svg.appendChild(p);
  });
  return svg;
}

const ICON_CHAT = [
  "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z",
];
const ICON_CLOSE = ["M18 6 6 18", "M6 6l12 12"];
const ICON_SEND = ["M22 2 11 13", "M22 2 15 22l-4-9-9-4 20-7z"];
const ICON_CHECK = ["M20 6 9 17l-5-5"];
const ICON_UPLOAD = [
  "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",
  "M17 8l-5-5-5 5",
  "M12 3v12",
];
const ICON_PHONE = [
  "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z",
];

/* ---------- panel construction ---------- */

let panel, messagesEl, quickEl, inputEl, sendBtn, titleEl, statusEl, closeBtn;

function buildPanel() {
  panel = el("div", "aia-chat-panel");
  panel.id = "chat-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", t("title"));
  panel.setAttribute("aria-hidden", "true");

  const header = el("div", "aia-chat-header");
  const avatar = el("div", "aia-chat-avatar");
  avatar.appendChild(svgIcon(ICON_CHAT));
  const headText = el("div", "aia-chat-head-text");
  titleEl = el("h2", "aia-chat-title", t("title"));
  statusEl = el("div", "aia-chat-status");
  statusEl.appendChild(el("span", "aia-chat-dot"));
  statusEl.appendChild(el("span", null, t("online")));
  headText.appendChild(titleEl);
  headText.appendChild(statusEl);
  closeBtn = el("button", "aia-chat-close");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", t("close"));
  closeBtn.appendChild(svgIcon(ICON_CLOSE));
  closeBtn.addEventListener("click", closeChat);
  header.appendChild(avatar);
  header.appendChild(headText);
  header.appendChild(closeBtn);

  messagesEl = el("div", "aia-chat-messages");
  messagesEl.id = "chat-messages";
  messagesEl.setAttribute("aria-live", "polite");

  quickEl = el("div", "aia-quick");

  const inputRow = el("div", "aia-input-row");
  inputEl = el("input", "aia-input");
  inputEl.type = "text";
  inputEl.placeholder = t("placeholder");
  inputEl.setAttribute("aria-label", t("placeholder"));
  inputEl.setAttribute("autocomplete", "off");
  inputEl.addEventListener("keydown", function (e) {
    if (e.key === "Enter") handleSend();
  });
  sendBtn = el("button", "aia-send");
  sendBtn.type = "button";
  sendBtn.setAttribute("aria-label", t("send"));
  sendBtn.appendChild(svgIcon(ICON_SEND));
  sendBtn.addEventListener("click", handleSend);
  inputRow.appendChild(inputEl);
  inputRow.appendChild(sendBtn);

  panel.appendChild(header);
  panel.appendChild(messagesEl);
  panel.appendChild(quickEl);
  panel.appendChild(inputRow);
  document.body.appendChild(panel);
}

function updateChrome() {
  if (!panel) return;
  titleEl.textContent = t("title");
  panel.setAttribute("aria-label", t("title"));
  statusEl.lastChild.textContent = t("online");
  closeBtn.setAttribute("aria-label", t("close"));
  sendBtn.setAttribute("aria-label", t("send"));
  inputEl.placeholder = t("placeholder");
  inputEl.setAttribute("aria-label", t("placeholder"));
}

/* ---------- messaging primitives ---------- */

function scrollDown() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function addBotText(text) {
  const wrap = el("div", "aia-msg aia-msg-bot");
  wrap.appendChild(el("div", "aia-bubble", text));
  messagesEl.appendChild(wrap);
  scrollDown();
  return wrap;
}

function addUserText(text) {
  const wrap = el("div", "aia-msg aia-msg-user");
  wrap.appendChild(el("div", "aia-bubble", text));
  messagesEl.appendChild(wrap);
  scrollDown();
  return wrap;
}

function addBotCard(node) {
  const wrap = el("div", "aia-msg aia-msg-bot aia-msg-card");
  const bubble = el("div", "aia-bubble");
  bubble.appendChild(node);
  wrap.appendChild(bubble);
  messagesEl.appendChild(wrap);
  scrollDown();
  return wrap;
}

function setQuick(chips) {
  quickEl.innerHTML = "";
  (chips || []).forEach(function (c) {
    const b = el("button", "aia-chip", c.label);
    b.type = "button";
    b.addEventListener("click", c.onClick);
    quickEl.appendChild(b);
  });
}

function whatsappButton(label) {
  const a = el("a", "aia-wa-btn", label || t("whatsappBtn"));
  a.href = WHATSAPP_URL;
  a.target = "_blank";
  a.rel = "noopener";
  a.prepend(svgIcon(ICON_PHONE));
  return a;
}

function showWhatsAppFallback(text) {
  addBotText(text || t("whatsappFallback"));
  const card = el("div", "aia-card");
  card.style.textAlign = "center";
  card.appendChild(whatsappButton());
  addBotCard(card);
  setQuick([{ label: t("backToStart"), onClick: showGreeting }]);
  state.step = "fallback";
}

/* ---------- open / close ---------- */

function openChat() {
  if (!panel) return;
  state.open = true;
  panel.classList.add("aia-open");
  panel.setAttribute("aria-hidden", "false");
  const fab = document.getElementById("chat-fab");
  if (fab) fab.setAttribute("aria-expanded", "true");
  const unread = document.getElementById("chat-unread");
  if (unread) unread.style.display = "none";
  const nudge = document.getElementById("chat-nudge");
  if (nudge) nudge.style.display = "none";
  if (!state.greeted) {
    state.greeted = true;
    showGreeting();
  }
  setTimeout(function () {
    inputEl.focus();
  }, 250);
}

function closeChat() {
  if (!panel) return;
  state.open = false;
  panel.classList.remove("aia-open");
  panel.setAttribute("aria-hidden", "true");
  const fab = document.getElementById("chat-fab");
  if (fab) fab.setAttribute("aria-expanded", "false");
}

/* ---------- step 1: greeting ---------- */

function showGreeting() {
  state.step = "greeting";
  addBotText(t("greeting"));
  addBotText(t("askWhat"));
  setQuick([
    { label: t("book"), onClick: startBooking },
    {
      label: t("curriculum"),
      onClick: function () {
        closeChat();
        const target = document.getElementById("curriculum");
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      },
    },
    { label: t("question"), onClick: showQuestionTopics },
  ]);
}

/* ---------- questions: canned booking answers only ---------- */

function showQuestionTopics() {
  state.step = "question";
  addBotText(t("qTopics"));
  setQuick([
    { label: t("qPlans"), onClick: function () { answerQuestion("qPlansA"); } },
    { label: t("qPay"), onClick: function () { answerQuestion("qPayA"); } },
    { label: t("qRefund"), onClick: function () { answerQuestion("qRefundA"); } },
    { label: t("qTeacher"), onClick: function () { answerQuestion("qTeacherA"); } },
    { label: t("qOther"), onClick: function () { answerQuestion("qOtherA"); } },
    { label: t("backToStart"), onClick: showGreeting },
  ]);
}

function answerQuestion(key) {
  addBotText(t(key));
  if (key === "qOtherA") {
    const card = el("div", "aia-card");
    card.style.textAlign = "center";
    card.appendChild(whatsappButton());
    addBotCard(card);
  }
  setQuick([
    { label: t("book"), onClick: startBooking },
    { label: t("backToStart"), onClick: showGreeting },
  ]);
  state.step = "question";
}

/* ---------- step 2: plans + payment from /config ---------- */

function priceText(plan) {
  if (!plan || plan.price === null || plan.price === undefined || plan.price === "") return "";
  return String(plan.price) + " " + t("egp");
}

function planById(id) {
  if (!state.config || !state.config.plans) return null;
  for (let i = 0; i < state.config.plans.length; i++) {
    if (state.config.plans[i].id === id) return state.config.plans[i];
  }
  return null;
}

function planLabel(id) {
  return id === "full" ? t("fullPlan") : t("singlePlan");
}

async function fetchConfig(qs) {
  const res = await fetch(WORKER_URL + "/config" + (qs || ""), { method: "GET" });
  if (!res.ok) throw new Error("config failed: " + res.status);
  return res.json();
}

/* The booking gate: a verified Google account is required before any
   booking step. A saved token from this site (chat, admin, or buyer
   area) is reused when it is still valid. The "ask a question" path
   stays usable without sign-in: it only serves canned answers and
   never creates a booking, so it cannot weaken this gate. */
async function startBooking() {
  const hadToken = !!state.googleToken;
  if (!state.googleToken) restoreGoogleIdentity();
  if (!state.googleToken) {
    showSignIn();
    return;
  }
  if (!hadToken) showSignedInCard();
  await startBookingFlow();
}

async function startBookingFlow() {
  state.step = "loading";
  setQuick([]);
  addBotText(t("loadingPlans"));
  let config;
  try {
    config = await fetchConfig("");
  } catch (e) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  if (!config || config.configured === false) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  state.config = config;
  askCountry();
}

/* ---------- step 2a: country first, no price is shown before this ---------- */

function askCountry() {
  state.step = "country";
  addBotText(t("askCountry"));
  const chips = COUNTRIES.map(function (c) {
    return {
      label: lang() === "ar" ? c.ar : c.en,
      onClick: function () {
        pickCountry(c.code);
      },
    };
  });
  chips.push({ label: t("otherCountry"), onClick: askOtherCountry });
  setQuick(chips);
}

function askOtherCountry() {
  state.step = "country-other";
  addBotText(t("typeCountry"));
  setQuick([]);
  inputEl.focus();
}

async function pickCountry(code, rawText) {
  const label = rawText || countryLabel(code);
  addUserText(label);
  state.country = code;
  state.countryLabel = label;
  setQuick([]);
  let config;
  try {
    config = await fetchConfig("?country=" + encodeURIComponent(code));
  } catch (e) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  if (!config || config.configured === false) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  state.config = config;
  showPlanChips();
}

/* ---------- step 2b: plan choice, still no price shown ---------- */

function showPlanChips() {
  state.step = "form-plan";
  addBotText(t("pickPlan"));
  const chips = (state.config.plans || []).map(function (plan) {
    return {
      label: planLabel(plan.id),
      onClick: function () {
        pickPlan(plan.id);
      },
    };
  });
  setQuick(chips);
}

async function pickPlan(planId) {
  addUserText(planLabel(planId));
  state.planId = planId;
  setQuick([]);
  let config;
  try {
    config = await fetchConfig(
      "?country=" + encodeURIComponent(state.country) + "&plan=" + encodeURIComponent(planId)
    );
  } catch (e) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  if (!config || config.configured === false || !config.plans || !config.plans.length) {
    showWhatsAppFallback(t("whatsappFallback"));
    return;
  }
  state.config = config;
  showPriceCard(config.plans[0]);
}

/* ---------- step 2c: price appears only now, EGP amount only ---------- */

function showPriceCard(plan) {
  state.step = "price";
  const card = el("div", "aia-card");
  card.appendChild(el("h3", null, t("priceTitle")));

  const row = el("div", "aia-plan-row");
  const left = el("div");
  left.appendChild(el("div", "aia-plan-name", planLabel(plan.id)));
  left.appendChild(el("div", "aia-plan-sub", plan.sessions === 1 ? t("singlePlanSub") : plan.sessions + " " + t("fullPlanSub")));
  row.appendChild(left);
  row.appendChild(el("div", "aia-plan-price", priceText(plan)));
  card.appendChild(row);

  const bonusTitle = el("h3", null, t("bonusesTitle"));
  bonusTitle.style.marginTop = "12px";
  card.appendChild(bonusTitle);
  const bonusList = el("ul", "aia-bonus");
  [t("bonus1"), t("bonus2")].forEach(function (b) {
    const li = el("li");
    li.appendChild(svgIcon(ICON_CHECK));
    li.appendChild(el("span", null, b));
    bonusList.appendChild(li);
  });
  card.appendChild(bonusList);

  const payTitle = el("h3", null, t("payTitle"));
  payTitle.style.marginTop = "12px";
  card.appendChild(payTitle);
  if (state.config.payment) {
    if (state.config.payment.vodafoneCash) {
      const r = el("div", "aia-pay-row");
      r.appendChild(el("span", "aia-pay-label", t("vodafone")));
      r.appendChild(el("span", "aia-pay-value", state.config.payment.vodafoneCash));
      card.appendChild(r);
    }
    if (state.config.payment.instapay) {
      const r = el("div", "aia-pay-row");
      r.appendChild(el("span", "aia-pay-label", t("instapay")));
      r.appendChild(el("span", "aia-pay-value", state.config.payment.instapay));
      card.appendChild(r);
    }
  }

  const go = el("button", "aia-gold-btn", t("continueBtn"));
  go.type = "button";
  go.addEventListener("click", startForm);
  card.appendChild(go);
  addBotCard(card);
  setQuick([]);
}

/* ---------- step 3: collect details ---------- */

function startForm() {
  /* Name and email come from the verified Google account, so the
     visitor is only asked for the WhatsApp number here. */
  if (state.googleName) state.name = state.googleName;
  if (state.googleEmail) state.email = state.googleEmail;
  if (state.name && state.email) {
    addBotText(t("prefilledDetails"));
    addBotText(state.name + " (" + state.email + ")");
    state.step = "form-phone";
    addBotText(t("askPhone"));
    setQuick([]);
    inputEl.focus();
    return;
  }
  state.step = "form-name";
  addBotText(t("askName"));
  setQuick([]);
  inputEl.focus();
}

function handleSend() {
  const value = inputEl.value.trim();
  if (!value) return;
  if (state.step === "country-other") {
    if (value.length < 2) {
      addBotText(t("typeCountry"));
      return;
    }
    inputEl.value = "";
    pickCountry(value, value);
    return;
  }
  if (state.step === "form-name") {
    if (value.length < 2) {
      addBotText(t("invalidName"));
      return;
    }
    state.name = value;
    addUserText(value);
    inputEl.value = "";
    if (state.googleEmail) {
      /* Email already comes from the verified Google account. */
      state.email = state.googleEmail;
      state.step = "form-phone";
      addBotText(t("askPhone"));
      return;
    }
    state.step = "form-email";
    addBotText(t("askEmail"));
    return;
  }
  if (state.step === "form-email") {
    if (!EMAIL_RE.test(value)) {
      addBotText(t("invalidEmail"));
      return;
    }
    state.email = value;
    addUserText(value);
    inputEl.value = "";
    state.step = "form-phone";
    addBotText(t("askPhone"));
    return;
  }
  if (state.step === "form-phone") {
    const digits = value.replace(/\D/g, "");
    if (digits.length < PHONE_MIN_DIGITS || digits.length > PHONE_MAX_DIGITS || digits !== value.replace(/[\s+\-()]/g, "")) {
      addBotText(t("invalidPhone"));
      return;
    }
    state.phone = digits;
    addUserText(value);
    inputEl.value = "";
    showSummary();
    return;
  }
  if (state.step === "question") {
    addUserText(value);
    inputEl.value = "";
    addBotText(t("qOtherA"));
    const card = el("div", "aia-card");
    card.style.textAlign = "center";
    card.appendChild(whatsappButton());
    addBotCard(card);
    return;
  }
  if (state.step === "greeting" || state.step === "idle") {
    addUserText(value);
    inputEl.value = "";
    addBotText(t("askWhat"));
    setQuick([
      { label: t("book"), onClick: startBooking },
      { label: t("question"), onClick: showQuestionTopics },
    ]);
    return;
  }
  inputEl.value = "";
}

/* ---------- step 4: summary + screenshot upload ---------- */

function showSummary() {
  state.step = "summary";
  setQuick([]);
  const plan = planById(state.planId);
  const card = el("div", "aia-card");
  card.appendChild(el("h3", null, t("summaryTitle")));
  const rows = [
    [t("nameLabel"), state.name],
    [t("emailLabel"), state.email],
    [t("phoneLabel"), state.phone],
    [t("planLabel"), planLabel(state.planId)],
    [t("amountLabel"), priceText(plan)],
  ];
  rows.forEach(function (r) {
    const row = el("div", "aia-summary-row");
    row.appendChild(el("span", null, r[0]));
    row.appendChild(el("span", null, r[1]));
    card.appendChild(row);
  });
  addBotCard(card);
  showUpload();
}

function showUpload() {
  state.step = "upload";
  const card = el("div", "aia-card");
  card.appendChild(el("h3", null, t("uploadTitle")));

  const zone = el("div", "aia-dropzone");
  zone.setAttribute("role", "button");
  zone.setAttribute("tabindex", "0");
  zone.appendChild(svgIcon(ICON_UPLOAD));
  zone.appendChild(el("p", null, t("dropText")));
  const hint = el("small", null, t("dropHint"));
  zone.appendChild(hint);

  const fileInput = el("input");
  fileInput.type = "file";
  fileInput.accept = "image/png,image/jpeg";
  fileInput.className = "aia-hidden";
  fileInput.setAttribute("aria-label", t("dropText"));

  const preview = el("img", "aia-preview aia-hidden");
  preview.alt = "";
  const fileName = el("div", "aia-file-name aia-hidden");

  const sendBtnEl = el("button", "aia-ocean-btn", t("sendReceipt"));
  sendBtnEl.type = "button";
  sendBtnEl.disabled = true;

  function pickFile(file) {
    if (!file) return;
    if (
      (file.type !== "image/png" && file.type !== "image/jpeg") ||
      file.size > MAX_UPLOAD_BYTES
    ) {
      addBotText(t("invalidFile"));
      return;
    }
    state.file = file;
    const reader = new FileReader();
    reader.onload = function () {
      state.fileDataUrl = String(reader.result || "");
      preview.src = state.fileDataUrl;
      preview.classList.remove("aia-hidden");
      fileName.textContent = file.name;
      fileName.classList.remove("aia-hidden");
      sendBtnEl.disabled = false;
      scrollDown();
    };
    reader.readAsDataURL(file);
  }

  zone.addEventListener("click", function () {
    fileInput.click();
  });
  zone.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });
  zone.addEventListener("dragover", function (e) {
    e.preventDefault();
    zone.classList.add("aia-dragging");
  });
  zone.addEventListener("dragleave", function () {
    zone.classList.remove("aia-dragging");
  });
  zone.addEventListener("drop", function (e) {
    e.preventDefault();
    zone.classList.remove("aia-dragging");
    const files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) pickFile(files[0]);
  });
  fileInput.addEventListener("change", function () {
    if (fileInput.files && fileInput.files.length) pickFile(fileInput.files[0]);
  });

  sendBtnEl.addEventListener("click", function () {
    sendUpload(sendBtnEl, zone);
  });

  /* A receipt already attached (for example after re-signing in when
     the token expired mid-upload) is restored into this fresh card. */
  if (state.file && state.fileDataUrl) {
    preview.src = state.fileDataUrl;
    preview.classList.remove("aia-hidden");
    fileName.textContent = state.file.name;
    fileName.classList.remove("aia-hidden");
    sendBtnEl.disabled = false;
  }

  card.appendChild(zone);
  card.appendChild(fileInput);
  card.appendChild(preview);
  card.appendChild(fileName);
  card.appendChild(sendBtnEl);
  addBotCard(card);
}

function fileBase64() {
  const comma = state.fileDataUrl.indexOf(",");
  return comma >= 0 ? state.fileDataUrl.slice(comma + 1) : "";
}

/* ---------- step 5: AI check + pending ---------- */

function showChecking() {
  const card = el("div", "aia-card");
  card.appendChild(el("h3", null, t("checking")));
  const list = el("ul", "aia-checks");
  [t("checkAmount"), t("checkRef"), t("checkDate")].forEach(function (label) {
    const li = el("li");
    li.appendChild(el("span", "aia-spinner"));
    li.appendChild(el("span", null, label));
    list.appendChild(li);
  });
  card.appendChild(list);
  return addBotCard(card);
}

async function sendUpload(btn, zone) {
  if (!state.file || !state.fileDataUrl) return;
  if (state.attemptsUsed >= MAX_UPLOAD_ATTEMPTS) {
    showNoAttempts();
    return;
  }
  btn.disabled = true;
  if (zone) zone.style.pointerEvents = "none";
  state.step = "checking";
  setQuick([]);
  const checkingWrap = showChecking();
  addBotText(t("uploading"));
  state.attemptsUsed += 1;

  let res;
  try {
    const response = await fetch(WORKER_URL + "/upload", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + state.googleToken,
      },
      body: JSON.stringify({
        name: state.name,
        email: state.email,
        phone: state.phone,
        country: state.country,
        plan: state.planId,
        imageBase64: fileBase64(),
        mimeType: state.file.type,
        sessionId: state.sessionId,
      }),
    });
    if (response.status === 401) {
      /* Token expired or invalid: the Worker rejected the request
         before counting an upload attempt, so re-signing in and
         retrying costs nothing. */
      checkingWrap.remove();
      clearGoogleIdentity();
      addBotText(t("signinNeeded"));
      showSignIn();
      return;
    }
    res = await response.json();
  } catch (e) {
    checkingWrap.remove();
    addBotText(t("networkError"));
    const card = el("div", "aia-card");
    card.style.textAlign = "center";
    card.appendChild(whatsappButton());
    addBotCard(card);
    offerRetry();
    return;
  }

  checkingWrap.remove();

  if (res && res.ok === true && res.orderRef) {
    showPending(res.orderRef);
    return;
  }

  const attemptsLeft =
    res && typeof res.attemptsLeft === "number"
      ? res.attemptsLeft
      : Math.max(0, MAX_UPLOAD_ATTEMPTS - state.attemptsUsed);
  showFailure(res, attemptsLeft);
}

function failDetail(res) {
  if (!res) return t("failBody");
  if (res.reason === "amount_mismatch") return t("amountMismatch");
  if (res.reason === "destination_mismatch") return t("destinationMismatch");
  if (res.reason === "not_receipt") return t("notReceipt");
  if (res.reason === "date_old") return t("dateOld");
  if (res.reason === "low_confidence") return t("lowConfidence");
  return t("failBody");
}

function showFailure(res, attemptsLeft) {
  state.step = "failed";
  addBotText(t("failTitle"));
  const card = el("div", "aia-card");
  const err = el("p", "aia-error", failDetail(res));
  err.style.margin = "0";
  card.appendChild(err);
  if (attemptsLeft > 0) {
    card.appendChild(el("div", "aia-attempts", t("attemptsLeft") + ": " + attemptsLeft));
    const retry = el("button", "aia-ocean-btn", t("tryAgain"));
    retry.type = "button";
    retry.addEventListener("click", function () {
      state.file = null;
      state.fileDataUrl = "";
      showUpload();
    });
    card.appendChild(retry);
  }
  card.appendChild(whatsappButton());
  addBotCard(card);
  if (attemptsLeft <= 0) {
    addBotText(t("noAttempts"));
    setQuick([{ label: t("backToStart"), onClick: showGreeting }]);
  }
}

function offerRetry() {
  state.file = null;
  state.fileDataUrl = "";
  if (state.attemptsUsed < MAX_UPLOAD_ATTEMPTS) {
    const left = MAX_UPLOAD_ATTEMPTS - state.attemptsUsed;
    addBotText(t("attemptsLeft") + ": " + left);
    showUpload();
  } else {
    showNoAttempts();
  }
}

function showNoAttempts() {
  state.step = "done";
  addBotText(t("noAttempts"));
  const card = el("div", "aia-card");
  card.style.textAlign = "center";
  card.appendChild(whatsappButton());
  addBotCard(card);
  setQuick([{ label: t("backToStart"), onClick: showGreeting }]);
}

function showPending(orderRef) {
  state.step = "done";
  setQuick([]);
  const card = el("div", "aia-card aia-pending");
  card.appendChild(el("h3", null, t("pendingTitle")));
  card.appendChild(el("p", null, t("pendingBody")));
  const ref = el("span", "aia-order-ref", t("orderLabel") + " #" + orderRef);
  card.appendChild(ref);
  card.appendChild(el("p", null, t("openChat")));
  addBotCard(card);
}

/* ---------- wire up ---------- */

function init() {
  buildPanel();

  const fab = document.getElementById("chat-fab");
  if (fab) {
    fab.addEventListener("click", openChat);
    fab.setAttribute("aria-expanded", "false");
  }

  document.addEventListener("click", function (e) {
    const target = e.target && e.target.closest ? e.target.closest("[data-open-chat]") : null;
    if (target) {
      e.preventDefault();
      openChat();
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && state.open) closeChat();
  });

  if (window.MutationObserver) {
    const observer = new MutationObserver(function (mutations) {
      for (let i = 0; i < mutations.length; i++) {
        if (mutations[i].attributeName === "lang" || mutations[i].attributeName === "dir") {
          updateChrome();
          break;
        }
      }
    });
    observer.observe(document.documentElement, { attributes: true });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
