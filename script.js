document.documentElement.classList.add('js-anim');
/* ==========================================================================
   Atmatek, landing page behavior
   Copy lives in the I18N dictionary (ar / en).
   Course content lives in SESSIONS. Edit that array to change the outline.
   Language choice and sound preference persist in localStorage.
   Booking buttons carry data-open-chat, chat.js binds them and opens
   the booking chat, so this file opens no chat panel itself.
   ========================================================================== */

/* ---------- Landing videos (2 public slots) ----------
   Slot 1 TRAILER: #trailer-video, file videos/trailer.mp4.
   Slot 2 COURSE INTRO: #intro-video, file videos/intro.mp4.
   Both are PUBLIC marketing videos (unlike the gated course videos in
   the buyer area). Until the real files arrive, each card stays a clean
   placeholder with its play button disabled, never a broken player.
   When a file arrives, swap that card's placeholder for a <video> with
   the same custom chrome as the buyer player. Both slots now hold their
   real files: trailer 58s, intro 48s. */

/* ---------- Trailer player ---------- */
/* The play/pause toggle lives in inline onclick handlers on the button and
   the video itself, so it works even if this file loads stale from cache.
   This block only keeps the button icon in sync with the video state. */
const trailerVideo = document.getElementById("trailerPlayer");
const trailerPlayBtn = document.getElementById("trailerPlayBtn");
if (trailerVideo && trailerPlayBtn) {
  const TRAILER_PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const TRAILER_PAUSE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  const setTrailerBtn = (playing) => {
    trailerPlayBtn.innerHTML = playing ? TRAILER_PAUSE_SVG : TRAILER_PLAY_SVG;
    trailerPlayBtn.classList.toggle("is-playing", playing);
    trailerPlayBtn.setAttribute("aria-label", playing ? "إيقاف التريلر" : "تشغيل التريلر");
  };
  trailerVideo.addEventListener("play", () => setTrailerBtn(true));
  trailerVideo.addEventListener("pause", () => setTrailerBtn(false));
  trailerVideo.addEventListener("ended", () => setTrailerBtn(false));
}

/* ---------- Intro player ---------- */
/* Same pattern as the trailer: the toggle lives in inline onclick
   handlers, this block only keeps the button icon in sync. */
const introVideo = document.getElementById("introPlayer");
const introPlayBtn = document.getElementById("introPlayBtn");
if (introVideo && introPlayBtn) {
  const INTRO_PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
  const INTRO_PAUSE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';
  const setIntroBtn = (playing) => {
    introPlayBtn.innerHTML = playing ? INTRO_PAUSE_SVG : INTRO_PLAY_SVG;
    introPlayBtn.classList.toggle("is-playing", playing);
    introPlayBtn.setAttribute("aria-label", playing ? "إيقاف الفيديو التعريفي" : "تشغيل الفيديو التعريفي");
  };
  introVideo.addEventListener("play", () => setIntroBtn(true));
  introVideo.addEventListener("pause", () => setIntroBtn(false));
  introVideo.addEventListener("ended", () => setIntroBtn(false));
}

/* ---------- Course content (edit here) ---------- */
const SESSIONS = [
  {
    id: 1,
    icon: "mail",
    ar: {
      title: "التفعيل وإرسال الإيميلات (١)",
      desc: "نفعّل الأداة ونبعت أول إيميلات تلقائية لعملاء حقيقيين.",
      details: "هنفعّل الأداة ونربطها بحسابك، وبعدين نبني أول سير عمل لإرسال إيميلات تلقائية لعملاء حقيقيين.",
    },
    en: {
      title: "Activation and Sending Emails (Part 1)",
      desc: "Activate the tool and send your first automated emails to real customers.",
      details: "We connect and activate the tool, then build your first automated email workflow for real customers.",
    },
  },
  {
    id: 2,
    icon: "mail",
    ar: {
      title: "إرسال الإيميلات (٢)",
      desc: "نكمّل: قوائم، صياغة ذكية، ومتابعة الردود.",
      details: "قوائم المستلمين، الصياغة بالذكاء الاصطناعي، ومتابعة الردود تلقائياً.",
    },
    en: {
      title: "Sending Emails (Part 2)",
      desc: "Lists, smart drafting, and automatic reply follow-up.",
      details: "Recipient lists, AI-assisted drafting, and automatic follow-up on replies.",
    },
  },
  {
    id: 3,
    icon: "share",
    ar: {
      title: "أتمتة السوشيال ميديا",
      desc: "تنفيذ المهام على كل المنصات من غير ما تلمسها.",
      details: "جدولة وتنفيذ المهام على المنصات المختلفة من مكان واحد.",
    },
    en: {
      title: "Social Media Automation",
      desc: "Run tasks across every platform without touching them.",
      details: "Schedule and run tasks across different platforms from one place.",
    },
  },
  {
    id: 4,
    icon: "bot",
    ar: {
      title: "صناعة الشات بوت وأتمتته",
      desc: "بوت يرد على العملاء ويشتغل ٢٤ ساعة.",
      details: "بناء بوت يرد ويجاوب ويحجز بدل الشغل اليدوي، وتشغيله على مدار الساعة.",
    },
    en: {
      title: "Chatbot Creation and Automation",
      desc: "A bot that answers customers and works 24/7.",
      details: "Build a bot that replies, answers questions, and takes bookings instead of manual work.",
    },
  },
  {
    id: 5,
    icon: "spark",
    ar: {
      title: "المحتوى والنشر التلقائي",
      desc: "نصنع المحتوى وننشره من غير شغل يدوي.",
      details: "من الفكرة للنشر: إنشاء المحتوى وجدولته ونشره تلقائياً.",
    },
    en: {
      title: "Automated Content and Publishing",
      desc: "Create content and publish it without manual work.",
      details: "From idea to publication: create, schedule, and publish content automatically.",
    },
  },
  {
    id: 6,
    icon: "grid",
    ar: {
      title: "تطوير المواقع Full-Stack",
      desc: "نبني موقع كامل بمساعدة الـAI من الصفر.",
      details: "بناء موقع كامل من الصفر بمساعدة الذكاء الاصطناعي، من الواجهة للسيرفر.",
    },
    en: {
      title: "Full-Stack Web Development",
      desc: "Build a complete website from scratch with AI assistance.",
      details: "Build a complete website from scratch with AI help, from frontend to backend.",
    },
  },
  {
    id: 7,
    icon: "globe",
    ar: {
      title: "ربط الدومين ورفع المشروع",
      desc: "ربط الدومين ورفع المشروع على GitHub.",
      details: "ربط الدومين الخاص بك، ورفع المشروع على GitHub خطوة بخطوة.",
    },
    en: {
      title: "Domain Setup and Project Upload",
      desc: "Connect your domain and upload the project to GitHub.",
      details: "Connect your own domain and upload the project to GitHub step by step.",
    },
  },
  {
    id: 8,
    icon: "rocket",
    token: true,
    ar: {
      title: "تطبيقات متقدمة + ١ مليار توكن",
      desc: "مشاريع متقدمة ورصيد ١ مليار توكن للتطبيق.",
      details: "مشاريع تطبيقية متقدمة مع رصيد ١ مليار توكن لتنفيذها.",
    },
    en: {
      title: "Advanced Projects + 1 Billion Tokens",
      desc: "Advanced projects and a 1-billion-token allowance to build with.",
      details: "Advanced hands-on projects with a 1-billion-token allowance to build them.",
    },
  },
];

/* ---------- Icons (1.8px rounded line style) ---------- */
const ICONS = {
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  bot: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
  rocket: '<path d="M5 19c2-1 3-3 3-6l4-4c3-3 6-3 7-3 0 1 0 4-3 7l-4 4c-3 0-5 1-7 2Z"/><circle cx="15" cy="9" r="1.5"/>',
};

const AR_DIGITS = ["١", "٢", "٣", "٤", "٥", "٦", "٧", "٨"];

/* ---------- UI copy ---------- */
const I18N = {
  ar: {
    skipLink: "تخطي إلى المحتوى",
    navHome: "الرئيسية",
    navTrailer: "التريلر",
    navCurriculum: "المنهج",
    navWhy: "لماذا الكورس",
    navBonuses: "المزايا",
    brandName: "أتمتك",
    ctaBookShort: "احجز مكانك",
    ctaBook: "احجز مكانك",
    adminDashboard: "لوحة التحكم",
    ctaTrailer: "شاهد التريلر",
    heroBadge: "الدفعة الأولى • 8 جلسات عملية",
    heroTitleA: "خلّي الذكاء الاصطناعي",
    heroTitleB: "يشتغل بدالك",
    heroSub: "تعلّم الأتمتة بمشاريع حقيقية، من الإيميلات والشات بوت لحد موقعك الكامل.",
    sessionsTitle: "الكورس بيغطي",
    sessionsChip: "٨ جلسات",
    sessionNum1: "١",
    sessionNum2: "٢",
    sessionNum3: "٣",
    sessionNum4: "٤",
    sessionNum5: "٥",
    sessionNum6: "٦",
    sessionNum7: "٧",
    sessionNum8: "٨",
    session1: "التفعيل والإيميلات",
    session2: "الإيميلات المتقدمة",
    session3: "أتمتة السوشيال ميديا",
    session4: "الشات بوت",
    session5: "أتمتة المحتوى",
    session6: "بناء الموقع كامل",
    session7: "الدومين و GitHub",
    session8: "المستوى المتقدم ومليار توكن",
    trailerSub: "٣ خطوات بسيطة وتكون معانا في الدفعة الجديدة",
    trailerChip: "تريلر الكورس",
    trailerTitle: "خطوات حجز الكورس",
    step1Title: "احجز مكانك",
    step1Desc: "من الشات بوت في دقيقتين",
    step2Title: "حوّل وارفع الإيصال",
    step2Desc: "فودافون كاش أو انستا باي",
    step3Title: "ادخل المكتبة",
    step3Desc: "فيديوهات الكورس تتفتح لك",
    curriculumEyebrow: "المنهج",
    curriculumTitle: "٨ جلسات، من أول إيميل لحد موقعك الشغال",
    curriculumSub: "كل جلسة تطبيق عملي كامل",
    tokenTag: "١ مليار توكن",
    bonus1Tag: "هدية ١",
    bonus1Title: "متابعة نتايجك وتقدمك طول الشهر",
    bonus2Tag: "هدية ٢",
    bonus2Title: "أدوات مشابهة مستقبلاً مع شرح تشغيلها",
    whyEyebrow: "ليه الكورس ده؟",
    whyTitle: "ليه الكورس ده؟",
    positioning: "الـAI Agent مش متاح في المنطقة العربية، بس ممكن نستخدمه في بلادنا بطريقة معينة، والكورس بيعلّمك الطريقة دي.",
    why1: "تطبيق عملي في كل جلسة · مش نظريات",
    why2: "نعلّمك الطريقة · مش بس أكواد جاهزة",
    why3: "ضمان استرداد ١٠٠٪ · لو مااستفدتش",
    trailerCaption: "اسمع قبل ما تتصفح · ٥٨ ثانية",
    introCaption: "فيديو تعريفي · ٤٨ ثانية",
    introWith: "مع م. محمود حزه",
    bookingTitle: "جاهز تبدأ؟ المقاعد محدودة",
    bookingSub: "احجز من الشات بوت وهيوصلك كل التفاصيل هناك",
    footerBrand: "أتمتك",
    footerName: "م. محمود حزه",
    footerWhatsApp: "واتساب",
    footerContact: "تواصل معنا",
    footerTerms: "الشروط",
    footerRefund: "سياسة الاسترداد",
    chatNudge: "احجز",
    chatFabLabel: "افتح مساعد الحجز",
    menuLabel: "القائمة",
    stickyBookText: "المقاعد محدودة",
    detailsOpen: "أقل تفاصيل",
    detailsClosed: "اعرف أكتر",
    soundOn: "الصوت شغال",
    soundOff: "الصوت مقفول",
  },
  en: {
    skipLink: "Skip to content",
    navHome: "Home",
    navTrailer: "Trailer",
    navCurriculum: "Curriculum",
    navWhy: "Why this course",
    navBonuses: "Bonuses",
    brandName: "Atmatek",
    ctaBookShort: "Book your seat",
    ctaBook: "Book your seat",
    adminDashboard: "Dashboard",
    ctaTrailer: "Watch the trailer",
    heroBadge: "First cohort • 8 hands-on sessions",
    heroTitleA: "Make AI work",
    heroTitleB: "for you",
    heroSub: "Learn automation through real projects, from emails and chatbots to your full website.",
    sessionsTitle: "The course covers",
    sessionsChip: "8 sessions",
    sessionNum1: "1",
    sessionNum2: "2",
    sessionNum3: "3",
    sessionNum4: "4",
    sessionNum5: "5",
    sessionNum6: "6",
    sessionNum7: "7",
    sessionNum8: "8",
    session1: "Setup & emails",
    session2: "Advanced emails",
    session3: "Social media automation",
    session4: "Chatbot",
    session5: "Content automation",
    session6: "Building the full website",
    session7: "Domain & GitHub",
    session8: "Advanced level & a billion tokens",
    trailerSub: "3 simple steps and you're with us in the new batch",
    trailerChip: "Course trailer",
    trailerTitle: "Course booking steps",
    step1Title: "Book your seat",
    step1Desc: "From the booking chat in two minutes",
    step2Title: "Pay and upload the receipt",
    step2Desc: "Vodafone Cash or InstaPay",
    step3Title: "Enter the library",
    step3Desc: "The course videos open up for you",
    curriculumEyebrow: "Curriculum",
    curriculumTitle: "8 sessions, from your first email to a live website",
    curriculumSub: "Every session is a complete hands-on project",
    tokenTag: "1 billion tokens",
    bonus1Tag: "Bonus 1",
    bonus1Title: "Follow-up on your results and progress all month",
    bonus2Tag: "Bonus 2",
    bonus2Title: "Similar tools in the future, with operating tutorials",
    whyEyebrow: "Why this course?",
    whyTitle: "Why this course?",
    positioning: "The AI agent is not available in the Arab region, but we can use it in our countries in a specific way, and this course teaches you that way.",
    why1: "Hands-on practice in every session · not theory",
    why2: "We teach the method · not just ready-made code",
    why3: "100% refund guarantee · if you don't benefit",
    trailerCaption: "Listen before you browse · 58 seconds",
    introCaption: "Intro video · 48 seconds",
    introWith: "with Eng. Mahmoud Hezza",
    bookingTitle: "Ready to start? Seats are limited",
    bookingSub: "Book through the chat and all the details will reach you there",
    footerBrand: "Atmatek",
    footerName: "Eng. Mahmoud Hezza",
    footerWhatsApp: "WhatsApp",
    footerContact: "Contact",
    footerTerms: "Terms",
    footerRefund: "Refund policy",
    chatNudge: "Book",
    chatFabLabel: "Open the booking assistant",
    menuLabel: "Menu",
    stickyBookText: "Seats are limited",
    detailsOpen: "Show less",
    detailsClosed: "Learn more",
    soundOn: "Sound on",
    soundOff: "Sound off",
  },
};

/* ---------- Storage (safe if blocked) ---------- */
const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage unavailable: keep going without persistence */
    }
  },
};

/* ---------- Language ---------- */
let currentLang = store.get("lang", "ar");

function applyLanguage(lang) {
  const dict = I18N[lang];
  currentLang = lang;

  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key] !== undefined) el.textContent = dict[key];
  });

  document.querySelectorAll("[data-lang-option]").forEach((el) => {
    const active = el.getAttribute("data-lang-option") === lang;
    el.classList.toggle("is-active", active);
  });

  document.getElementById("lang-toggle").setAttribute(
    "aria-label",
    lang === "ar" ? "Switch to English" : "التبديل للعربية"
  );

  const fab = document.getElementById("chat-fab");
  if (fab) fab.setAttribute("aria-label", dict.chatFabLabel);

  const menuBtn = document.getElementById("mobile-menu-btn");
  if (menuBtn) menuBtn.setAttribute("aria-label", dict.menuLabel);

  renderSessions(lang);
  updateSoundLabel();
  store.set("lang", lang);
}

/* ---------- Session cards ---------- */
function renderSessions(lang) {
  const grid = document.getElementById("session-grid");
  const dict = I18N[lang];
  const pad = (n) => String(n).padStart(2, "0");

  grid.innerHTML = "";

  SESSIONS.forEach((s) => {
    const content = s[lang];
    const card = document.createElement("article");
    card.className = "session-card reveal" + (s.token ? " is-tag-token" : "");

    const top = document.createElement("div");
    top.className = "session-top";
    top.innerHTML = `
      <span class="session-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">${ICONS[s.icon] || ""}</svg>
      </span>
      <span class="session-num" aria-hidden="true">${pad(s.id)}</span>
    `;

    const title = document.createElement("h3");
    title.textContent = content.title;

    const desc = document.createElement("p");
    desc.className = "session-desc";
    desc.textContent = content.desc;

    const meta = document.createElement("div");
    meta.className = "session-meta";
    const label = document.createElement("span");
    label.className = "session-label";
    label.textContent =
      lang === "ar" ? `الجلسة ${AR_DIGITS[s.id - 1]}` : `Session ${s.id}`;
    meta.appendChild(label);
    if (s.token) {
      const tag = document.createElement("span");
      tag.className = "tag tag-gold session-token-tag";
      tag.textContent = dict.tokenTag;
      meta.appendChild(tag);
    }

    const details = document.createElement("p");
    details.className = "session-details";
    details.id = `session-details-${s.id}`;
    details.textContent = content.details;
    details.hidden = true;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "session-toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-controls", details.id);
    toggle.textContent = dict.detailsClosed;
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      details.hidden = open;
      toggle.textContent = open ? dict.detailsClosed : dict.detailsOpen;
    });

    card.append(top, title, desc, meta, toggle, details);
    grid.appendChild(card);
  });

  observeReveals();
}

/* ---------- Scroll reveal ---------- */
let revealObserver = null;

function observeReveals() {
  const items = document.querySelectorAll(".reveal");

  if (prefersReducedMotion() || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
  }

  items.forEach((el) => {
    if (!el.classList.contains("is-visible")) revealObserver.observe(el);
  });
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/* ---------- Click sound (WebAudio, short tone) ---------- */
let audioCtx = null;
let soundOn = store.get("sound", "on") === "on";

function playClick() {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;

    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    osc.connect(gain).connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    /* audio not available: stay silent */
  }
}

function updateSoundLabel() {
  const btn = document.getElementById("sound-toggle");
  btn.setAttribute("aria-pressed", String(soundOn));
  btn.setAttribute("title", soundOn ? I18N[currentLang].soundOn : I18N[currentLang].soundOff);
}

/* ---------- Header: transparent over the hero, solid navy past it ----------
   The header is transparent over the dark-navy hero gradient (mockup p2)
   and turns solid token navy #0B2A4A once the hero has scrolled past it,
   so the white nav text stays readable over the light sections. */
function initHeaderState() {
  const header = document.querySelector(".site-header");
  const hero = document.querySelector(".hero");
  if (!header || !hero) return;
  const onScroll = () => {
    const pastHero = window.scrollY > Math.max(0, hero.offsetHeight - 72);
    header.classList.toggle("is-scrolled", pastHero);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();
}

/* ---------- Mobile menu (mockup p5 grid icon) ---------- */
function initMobileMenu() {
  const menuBtn = document.getElementById("mobile-menu-btn");
  const mobileNav = document.getElementById("mobile-nav");
  if (!menuBtn || !mobileNav) return;
  const closeMenu = () => {
    mobileNav.classList.remove("open");
    menuBtn.setAttribute("aria-expanded", "false");
  };
  menuBtn.addEventListener("click", () => {
    const open = mobileNav.classList.toggle("open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  mobileNav.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", closeMenu);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });
}

/* ---------- Sticky mobile booking bar ---------- */
function initStickyBar() {
  const onScroll = () => {
    document.body.classList.toggle("has-sticky", window.scrollY > 240);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

/* ---------- Admin dashboard button (admin Google account only) ----------
   The landing page shares the chat's stored Google token (same localStorage
   key). If it belongs to the admin account and is not expired, the header
   shows a Dashboard button; any other visitor (or nobody signed in) never
   sees it. The real gate is server-side: admin.html and the Worker only
   serve bookings to the admin account, so this button is only a shortcut. */
/* The admin's Google account: only this email ever sees a Dashboard button
   in the header. Named SITE_ADMIN_EMAIL (not ADMIN_EMAIL) because chat.js
   already declares a top-level ADMIN_EMAIL, and two classic scripts share
   one global scope: a second const with the same name kills the whole
   second script, which is exactly how the chat widget broke on 2026-12-05. */
const SITE_ADMIN_EMAIL = "mahmoudahezza@gmail.com";
const ADMIN_TOKEN_KEY = "ai_automation_google_token";

function isAdminSignedIn() {
  try {
    const tok = localStorage.getItem(ADMIN_TOKEN_KEY) || "";
    const parts = tok.split(".");
    if (parts.length !== 3) return false;
    let b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const payload = JSON.parse(atob(b64));
    return (
      payload &&
      payload.email === SITE_ADMIN_EMAIL &&
      (!payload.exp || payload.exp * 1000 > Date.now())
    );
  } catch (e) {
    return false;
  }
}

function updateAdminButton() {
  const btn = document.getElementById("admin-dash-btn");
  if (!btn) return;
  /* Inline display beats the stylesheet, so "none" always hides it and ""
     lets the normal header-button rules apply. */
  btn.style.display = isAdminSignedIn() ? "" : "none";
}

/* ---------- Wire up ---------- */
document.addEventListener("DOMContentLoaded", () => {
  applyLanguage(currentLang);
  updateAdminButton();
  /* The chat widget dispatches this after sign-in / sign-out, so the
     header button appears or disappears without a reload. */
  window.addEventListener("aia-auth-changed", updateAdminButton);
  window.addEventListener("storage", updateAdminButton);

  document.getElementById("lang-toggle").addEventListener("click", () => {
    applyLanguage(currentLang === "ar" ? "en" : "ar");
  });

  document.getElementById("sound-toggle").addEventListener("click", () => {
    soundOn = !soundOn;
    store.set("sound", soundOn ? "on" : "off");
    updateSoundLabel();
  });

  // Click sound on every button and link-styled button.
  document.addEventListener("click", (e) => {
    if (e.target.closest("button, .btn")) playClick();
  });

  initStickyBar();
  initHeaderState();
  initMobileMenu();
});
