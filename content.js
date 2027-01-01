(() => {
  "use strict";

  const DEFAULTS = {
    enabled: true,
    autoSubmit: true,
    usn: "",
    day: "",
    month: "",
    year: ""
  };

  const MONTH_NAMES = [
    "",
    "january", "february", "march", "april", "may", "june",
    "july", "august", "september", "october", "november", "december"
  ];

  const MONTH_SHORT = [
    "",
    "jan", "feb", "mar", "apr", "may", "jun",
    "jul", "aug", "sep", "oct", "nov", "dec"
  ];

  const COOLDOWN_KEY = "nmit_autologin_last_submit";
  const CACHE_KEY = "nmit_autologin_cfg_cache";
  const COOLDOWN_MS = 15000;
  let alreadySubmittedInPage = false;

  let badgeEl = null;

  function showStatus(text, isError = false) {
    try {
      if (!document.body) return;
      if (!badgeEl) {
        badgeEl = document.createElement("div");
        badgeEl.id = "nmit-autologin-badge";
        Object.assign(badgeEl.style, {
          position: "fixed",
          bottom: "16px",
          right: "16px",
          zIndex: "2147483647",
          padding: "10px 14px",
          borderRadius: "8px",
          fontFamily: "system-ui, -apple-system, sans-serif",
          fontSize: "13px",
          fontWeight: "600",
          color: "#ffffff",
          boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
          maxWidth: "300px",
          lineHeight: "1.35",
          transition: "opacity 0.25s ease"
        });
        document.body.appendChild(badgeEl);
      }
      badgeEl.style.background = isError ? "#b91c1c" : "#1e3a8a";
      badgeEl.textContent = `NMIT Auto-Login: ${text}`;
    } catch (_) {
      // Ignore UI errors
    }
  }

  function isVisible(el) {
    if (!el || el.disabled || el.type === "hidden") return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function dispatchFieldEvents(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function setNativeValue(el, value) {
    const prototype = el.tagName === "SELECT"
      ? window.HTMLSelectElement.prototype
      : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
    dispatchFieldEvents(el);
  }

  function attrText(el) {
    return [
      el.id,
      el.name,
      el.placeholder,
      el.getAttribute("aria-label"),
      el.title,
      el.className
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  }

  function findLabelText(el) {
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) return lbl.textContent.toLowerCase();
    }
    const parentLabel = el.closest("label");
    if (parentLabel) return parentLabel.textContent.toLowerCase();
    return "";
  }

  function findLoginForm() {
    const forms = Array.from(document.querySelectorAll("form"));
    if (forms.length === 0) return null;

    // Prefer form containing both a text/usn input and DOB selects or password input
    for (const form of forms) {
      const text = form.textContent.toLowerCase();
      const hasUsnInput = Array.from(form.querySelectorAll("input")).some((inp) => {
        const t = (inp.type || "text").toLowerCase();
        if (["hidden", "submit", "button", "checkbox", "radio", "password"].includes(t)) {
          return false;
        }
        return /usn|user/.test(attrText(inp)) || /usn|user/.test(findLabelText(inp));
      });
      const selects = form.querySelectorAll("select").length;
      const hasPassword = form.querySelector('input[type="password"]') !== null;
      const hasDate = form.querySelector('input[type="date"]') !== null;
      if (hasUsnInput && (selects >= 3 || hasPassword || hasDate)) {
        return form;
      }
      if (/login|date of birth|usn/.test(text) && (selects >= 3 || hasPassword || hasDate)) {
        return form;
      }
    }

    return forms.find((f) => isVisible(f)) || forms[0];
  }

  function findUsnInput(root) {
    const inputs = Array.from(root.querySelectorAll("input")).filter((inp) => {
      const t = (inp.type || "text").toLowerCase();
      return !["hidden", "submit", "button", "checkbox", "radio", "password", "date"].includes(t) && isVisible(inp);
    });

    if (inputs.length === 0) return null;

    // Priority 1: placeholder contains "usn"
    let match = inputs.find((inp) => (inp.placeholder || "").toLowerCase().includes("usn"));
    if (match) return match;

    // Priority 2: id/name/label matches usn or username
    match = inputs.find((inp) => /\b(usn|username|txtuser|userid|user)\b/.test(`${attrText(inp)} ${findLabelText(inp)}`));
    if (match) return match;

    // Priority 3: first visible text input inside login form
    return inputs[0];
  }

  function getFirstOptionText(select) {
    if (!select.options || select.options.length === 0) return "";
    return (select.options[0].textContent || "").trim().toLowerCase();
  }

  function classifySelect(select) {
    const first = getFirstOptionText(select);
    const meta = `${attrText(select)} ${findLabelText(select)}`;

    if (/\b(day|dd)\b/.test(first) || /\b(day|dd|dob_d)\b/.test(meta)) return "day";
    if (/\b(month|mm)\b/.test(first) || /\b(month|mm|dob_m)\b/.test(meta)) return "month";
    if (/\b(year|yyyy|yy)\b/.test(first) || /\b(year|yyyy|dob_y)\b/.test(meta)) return "year";

    const optionTexts = Array.from(select.options).map((o) => (o.textContent || "").trim().toLowerCase());
    if (optionTexts.some((t) => MONTH_NAMES.slice(1).includes(t) || MONTH_SHORT.slice(1).includes(t))) {
      return "month";
    }
    const numericVals = optionTexts
      .filter((t) => /^\d+$/.test(t))
      .map((t) => Number(t));
    if (numericVals.some((n) => n >= 1980 && n <= 2030)) {
      return "year";
    }
    if (numericVals.includes(1) && numericVals.includes(31) && numericVals.length >= 28 && numericVals.length <= 32) {
      return "day";
    }
    return null;
  }

  function findDobSelects(root) {
    const selects = Array.from(root.querySelectorAll("select")).filter(isVisible);
    const found = { day: null, month: null, year: null };

    for (const sel of selects) {
      const kind = classifySelect(sel);
      if (kind && !found[kind]) {
        found[kind] = sel;
      }
    }

    // Fallback if exactly 3 selects appear in Day / Month / Year order
    if ((!found.day || !found.month || !found.year) && selects.length === 3) {
      found.day = found.day || selects[0];
      found.month = found.month || selects[1];
      found.year = found.year || selects[2];
    }

    return found;
  }

  function selectOptionByCandidates(select, candidates, numericTarget = null) {
    const normalizedCandidates = candidates.map((c) => String(c).trim().toLowerCase());
    const options = Array.from(select.options);

    // Exact match on value or text
    let opt = options.find((o) => {
      const v = (o.value || "").trim().toLowerCase();
      const t = (o.textContent || "").trim().toLowerCase();
      return normalizedCandidates.includes(v) || normalizedCandidates.includes(t);
    });

    // Numeric fallback (e.g., "06" vs "6", "021" vs "21")
    if (!opt && numericTarget !== null) {
      opt = options.find((o) => {
        const v = (o.value || "").trim();
        const t = (o.textContent || "").trim();
        return (/^\d+$/.test(v) && Number(v) === numericTarget) ||
               (/^\d+$/.test(t) && Number(t) === numericTarget);
      });
    }

    // Prefix fallback for months like "Jun - 06" or "June"
    if (!opt) {
      opt = options.find((o) => {
        const t = (o.textContent || "").trim().toLowerCase();
        return normalizedCandidates.some((c) => c.length >= 3 && t.startsWith(c));
      });
    }

    if (!opt) return false;

    for (const o of options) {
      o.selected = (o === opt);
    }
    setNativeValue(select, opt.value);
    return true;
  }

  function findSubmitButton(root) {
    const candidates = Array.from(
      root.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]')
    ).filter(isVisible);

    // Priority 1: explicit submit button
    let btn = candidates.find((el) => (el.type || "").toLowerCase() === "submit");
    if (btn) return btn;

    // Priority 2: text/value says LOGIN / Log in / Sign in
    btn = candidates.find((el) => {
      const label = (el.textContent || el.value || "").trim().toLowerCase();
      return /\blog\s*in\b|\bsign\s*in\b/.test(label);
    });
    if (btn) return btn;

    // Priority 3: id/name matches login/submit
    btn = candidates.find((el) => /login|submit/.test(attrText(el)));
    return btn || null;
  }

  function hasLoginError(root) {
    const scope = root && root !== document ? root : document.body;
    if (!scope) return false;
    const errorSelectors = [
      ".alert-danger", ".alert-error", ".error", ".invalid-feedback",
      "#system-message", ".system-message", ".message-error", ".uk-alert-danger"
    ];
    for (const sel of errorSelectors) {
      const el = document.querySelector(sel);
      if (el && isVisible(el) && el.textContent.trim().length > 0) {
        if (/invalid|incorrect|wrong|fail|error|mismatch|denied|captcha/i.test(el.textContent)) {
          return true;
        }
      }
    }
    return false;
  }

  function hasCaptcha(root) {
    const scope = root || document;
    return Boolean(
      scope.querySelector('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], .g-recaptcha, .h-captcha, .cf-turnstile')
    );
  }

  function fillAndLogin(config, forceSubmit = false) {
    const root = findLoginForm() || document;
    const usnInput = findUsnInput(root);
    if (!usnInput) {
      return { ok: false, reason: "Login form not found on this page" };
    }

    const dayNum = parseInt(config.day, 10);
    const monthNum = parseInt(config.month, 10);
    const yearNum = parseInt(config.year, 10);
    const pad2 = (n) => String(n).padStart(2, "0");

    // Fill USN
    setNativeValue(usnInput, config.usn.trim());

    let dobFilled = false;

    // Strategy A: Separate Day / Month / Year <select> dropdowns (standard NMIT portal)
    const dobSelects = findDobSelects(root);
    if (dobSelects.day && dobSelects.month && dobSelects.year) {
      const okDay = selectOptionByCandidates(dobSelects.day, [String(dayNum), pad2(dayNum)], dayNum);
      const okMonth = selectOptionByCandidates(
        dobSelects.month,
        [MONTH_NAMES[monthNum], MONTH_SHORT[monthNum], String(monthNum), pad2(monthNum)],
        monthNum
      );
      const okYear = selectOptionByCandidates(dobSelects.year, [String(yearNum)], yearNum);
      dobFilled = okDay && okMonth && okYear;
      if (!dobFilled) {
        showStatus("Could not match one of the Date of Birth options.", true);
        return { ok: false, reason: "DOB option mismatch" };
      }
    } else {
      // Strategy B: Single <input type="date">
      const dateInput = root.querySelector('input[type="date"]');
      if (dateInput && isVisible(dateInput)) {
        setNativeValue(dateInput, `${yearNum}-${pad2(monthNum)}-${pad2(dayNum)}`);
        dobFilled = true;
      } else {
        // Strategy C: Single <input type="password">
        const pwdInput = root.querySelector('input[type="password"]');
        if (pwdInput && isVisible(pwdInput)) {
          setNativeValue(pwdInput, `${yearNum}-${pad2(monthNum)}-${pad2(dayNum)}`);
          dobFilled = true;
        }
      }
    }

    if (!dobFilled) {
      showStatus("USN filled, but Date of Birth fields were not found.", true);
      return { ok: false, reason: "DOB fields not found" };
    }

    if (hasCaptcha(root)) {
      showStatus("Details filled. Complete the CAPTCHA to log in.");
      return { ok: true, submitted: false, reason: "CAPTCHA present" };
    }

    if (!forceSubmit && !config.autoSubmit) {
      showStatus("Details filled (auto-submit is turned off).");
      return { ok: true, submitted: false, reason: "Auto-submit disabled" };
    }

    if (!forceSubmit && hasLoginError(root)) {
      showStatus("Login error detected — paused auto-submit. Verify details.", true);
      return { ok: true, submitted: false, reason: "Login error detected" };
    }

    if (!forceSubmit) {
      try {
        const last = Number(sessionStorage.getItem(COOLDOWN_KEY) || "0");
        if (Date.now() - last < COOLDOWN_MS) {
          showStatus("Details filled (paused briefly to avoid reload loop).");
          return { ok: true, submitted: false, reason: "Cooldown active" };
        }
      } catch (_) {
        // Ignore sessionStorage restrictions
      }
    }

    if (!forceSubmit && alreadySubmittedInPage) {
      return { ok: true, submitted: false, reason: "Already submitted" };
    }

    alreadySubmittedInPage = true;
    showStatus(`Filled ${config.usn} — logging in...`);

    try {
      sessionStorage.setItem(COOLDOWN_KEY, String(Date.now()));
    } catch (_) {
      // Ignore sessionStorage restrictions
    }

    // Minimal delay (20ms) so synchronous change/input listeners (e.g. putdob) finish before submit
    setTimeout(() => {
      const btn = findSubmitButton(root);
      if (btn) {
        btn.click();
      } else if (root.tagName === "FORM") {
        if (typeof root.requestSubmit === "function") {
          root.requestSubmit();
        } else {
          root.submit();
        }
      }
    }, 20);

    return { ok: true, submitted: true };
  }

  function loadConfigSync() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
    } catch (_) {
      // Ignore storage errors
    }
    return { ...DEFAULTS };
  }

  function saveConfigCache(cfg) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cfg));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function loadConfig(cb) {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(DEFAULTS, (items) => {
        const merged = { ...DEFAULTS, ...items };
        saveConfigCache(merged);
        cb(merged);
      });
    } else {
      cb(loadConfigSync());
    }
  }

  // Listen for manual trigger from popup
  if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg && msg.type === "NMIT_FILL_AND_LOGIN") {
        if (msg.profile && msg.profile.usn) {
          const override = {
            ...DEFAULTS,
            ...loadConfigSync(),
            usn: msg.profile.usn,
            day: String(msg.profile.day),
            month: String(msg.profile.month),
            year: String(msg.profile.year)
          };
          saveConfigCache(override);
          sendResponse(fillAndLogin(override, true));
          return true;
        }
        loadConfig((cfg) => {
          const result = fillAndLogin(cfg, true);
          sendResponse(result);
        });
        return true;
      }
      return false;
    });
  }

  // Keep localStorage cache synced when user switches profiles in popup
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      const next = { ...loadConfigSync() };
      for (const key of ["enabled", "autoSubmit", "usn", "day", "month", "year"]) {
        if (changes[key] && changes[key].newValue !== undefined) {
          next[key] = changes[key].newValue;
        }
      }
      saveConfigCache(next);
    });
  }

  // Block only the two specific update modals (#modal-example and #modal-example6)
  const BLOCKED_MODAL_IDS = new Set(["modal-example", "modal-example6"]);

  function installUpdateModalBlocker() {
    if (document.getElementById("nmit-blocked-modals-style")) return;

    const injectStyle = () => {
      if (document.getElementById("nmit-blocked-modals-style")) return;
      const root = document.head || document.documentElement;
      if (!root) return;
      const style = document.createElement("style");
      style.id = "nmit-blocked-modals-style";
      style.textContent = "#modal-example, #modal-example6 { display: none !important; visibility: hidden !important; pointer-events: none !important; }";
      root.appendChild(style);
    };

    const cleanupBlockedModal = (el) => {
      if (!el || !BLOCKED_MODAL_IDS.has(el.id)) return;
      if (el.classList.contains("uk-open")) {
        el.classList.remove("uk-open");
      }
      if (el.style.display !== "none") {
        el.style.display = "none";
      }
      el.setAttribute("aria-hidden", "true");
      // Release scroll lock only if no other UIkit modal is open
      if (
        document.documentElement.classList.contains("uk-modal-page") &&
        !document.querySelector(".uk-modal.uk-open")
      ) {
        document.documentElement.classList.remove("uk-modal-page");
      }
    };

    const sweep = () => {
      for (const id of BLOCKED_MODAL_IDS) {
        cleanupBlockedModal(document.getElementById(id));
      }
    };

    injectStyle();
    sweep();

    // Prevent UIkit from opening either targeted modal
    for (const evtName of ["beforeshow", "show", "shown"]) {
      document.addEventListener(
        evtName,
        (e) => {
          const target = e.target;
          if (target && target.id && BLOCKED_MODAL_IDS.has(target.id)) {
            if (evtName === "beforeshow") {
              e.preventDefault();
              e.stopPropagation();
            }
            cleanupBlockedModal(target);
          }
        },
        true
      );
    }

    const modalObserver = new MutationObserver(() => {
      injectStyle();
      sweep();
    });
    modalObserver.observe(document.documentElement || document, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style"]
    });
    document.addEventListener("DOMContentLoaded", () => {
      injectStyle();
      sweep();
    }, { once: true });
  }

  installUpdateModalBlocker();

  // Expose helper for automated testing
  window.__nmitAutoLogin = { fillAndLogin, findLoginForm, findUsnInput, findDobSelects, findSubmitButton };

  // Fast path: read cached/default config synchronously (0ms IPC wait) and fire immediately
  let activeCfg = loadConfigSync();

  // Keep cache fresh from chrome.storage.sync in the background
  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(DEFAULTS, (items) => {
      activeCfg = { ...DEFAULTS, ...items };
      saveConfigCache(activeCfg);
    });
  }

  if (activeCfg.enabled) {
    const attempt = () => {
      if (alreadySubmittedInPage) return true;
      const form = findLoginForm();
      if (!form) return false;
      const usnInput = findUsnInput(form);
      if (!usnInput) return false;
      // Ensure either all 3 DOB selects or an alt DOB input and a submit button exist before firing
      const dobSelects = findDobSelects(form);
      const hasSelects = dobSelects.day && dobSelects.month && dobSelects.year && dobSelects.year.options.length > 1;
      const hasAlt = Boolean(form.querySelector('input[type="date"], input[type="password"]'));
      if (!hasSelects && !hasAlt) return false;
      const btn = findSubmitButton(form);
      if (!btn && document.readyState === "loading") return false;
      fillAndLogin(activeCfg, false);
      return true;
    };

    if (!attempt()) {
      const observer = new MutationObserver(() => {
        if (attempt()) {
          observer.disconnect();
        }
      });
      observer.observe(document, {
        childList: true,
        subtree: true
      });
      document.addEventListener("DOMContentLoaded", () => {
        if (attempt()) observer.disconnect();
      }, { once: true });
      setTimeout(() => observer.disconnect(), 8000);
    }
  }
})();
