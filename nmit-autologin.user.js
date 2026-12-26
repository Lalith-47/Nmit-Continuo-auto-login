// ==UserScript==
// @name         NMIT Parent Portal Auto-Login
// @namespace    https://nmitparents.contineo.in/
// @version      1.0.0
// @description  Automatically fills USN and Date of Birth and logs into the NMIT Contineo Parent Portal.
// @match        https://nmitparents.contineo.in/*
// @match        http://nmitparents.contineo.in/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  "use strict";

  // Fill in your USN and Date of Birth before installing this userscript.
  const CONFIG = {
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
  const COOLDOWN_MS = 15000;

  function isVisible(el) {
    if (!el || el.disabled || el.type === "hidden") return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function attrText(el) {
    return [el.id, el.name, el.placeholder, el.getAttribute("aria-label"), el.title, el.className]
      .filter(Boolean).join(" ").toLowerCase();
  }

  function findLabelText(el) {
    if (el.id) {
      const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (lbl) return lbl.textContent.toLowerCase();
    }
    const parentLabel = el.closest("label");
    return parentLabel ? parentLabel.textContent.toLowerCase() : "";
  }

  function findLoginForm() {
    const forms = Array.from(document.querySelectorAll("form"));
    for (const form of forms) {
      const selects = form.querySelectorAll("select").length;
      const hasPassword = form.querySelector('input[type="password"]') !== null;
      const hasDate = form.querySelector('input[type="date"]') !== null;
      if ((selects >= 3 || hasPassword || hasDate) && /login|date of birth|usn/.test(form.textContent.toLowerCase())) {
        return form;
      }
    }
    return forms.find(isVisible) || forms[0] || null;
  }

  function findUsnInput(root) {
    const inputs = Array.from(root.querySelectorAll("input")).filter((inp) => {
      const t = (inp.type || "text").toLowerCase();
      return !["hidden", "submit", "button", "checkbox", "radio", "password", "date"].includes(t) && isVisible(inp);
    });
    return (
      inputs.find((inp) => (inp.placeholder || "").toLowerCase().includes("usn")) ||
      inputs.find((inp) => /\b(usn|username|txtuser|userid|user)\b/.test(`${attrText(inp)} ${findLabelText(inp)}`)) ||
      inputs[0] ||
      null
    );
  }

  function classifySelect(select) {
    const first = select.options && select.options.length ? (select.options[0].textContent || "").trim().toLowerCase() : "";
    const meta = `${attrText(select)} ${findLabelText(select)}`;
    if (/\b(day|dd)\b/.test(first) || /\b(day|dd|dob_d)\b/.test(meta)) return "day";
    if (/\b(month|mm)\b/.test(first) || /\b(month|mm|dob_m)\b/.test(meta)) return "month";
    if (/\b(year|yyyy|yy)\b/.test(first) || /\b(year|yyyy|dob_y)\b/.test(meta)) return "year";
    const texts = Array.from(select.options).map((o) => (o.textContent || "").trim().toLowerCase());
    if (texts.some((t) => MONTH_NAMES.slice(1).includes(t) || MONTH_SHORT.slice(1).includes(t))) return "month";
    const nums = texts.filter((t) => /^\d+$/.test(t)).map(Number);
    if (nums.some((n) => n >= 1980 && n <= 2030)) return "year";
    if (nums.includes(1) && nums.includes(31) && nums.length >= 28 && nums.length <= 32) return "day";
    return null;
  }

  function selectOptionByCandidates(select, candidates, numTarget) {
    const norm = candidates.map((c) => String(c).trim().toLowerCase());
    const opts = Array.from(select.options);
    const opt =
      opts.find((o) => norm.includes((o.value || "").trim().toLowerCase()) || norm.includes((o.textContent || "").trim().toLowerCase())) ||
      opts.find((o) => {
        const v = (o.value || "").trim();
        const t = (o.textContent || "").trim();
        return (/^\d+$/.test(v) && Number(v) === numTarget) || (/^\d+$/.test(t) && Number(t) === numTarget);
      }) ||
      opts.find((o) => norm.some((c) => c.length >= 3 && (o.textContent || "").trim().toLowerCase().startsWith(c)));
    if (!opt) return false;
    opts.forEach((o) => { o.selected = o === opt; });
    setNativeValue(select, opt.value);
    return true;
  }

  function findSubmitButton(root) {
    const els = Array.from(root.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]')).filter(isVisible);
    return (
      els.find((el) => (el.type || "").toLowerCase() === "submit") ||
      els.find((el) => /\blog\s*in\b|\bsign\s*in\b/.test((el.textContent || el.value || "").trim().toLowerCase())) ||
      els.find((el) => /login|submit/.test(attrText(el))) ||
      null
    );
  }

  function run() {
    if (!CONFIG.enabled) return false;
    const root = findLoginForm();
    if (!root) return false;
    const usnInput = findUsnInput(root);
    if (!usnInput) return false;

    const d = parseInt(CONFIG.day, 10);
    const m = parseInt(CONFIG.month, 10);
    const y = parseInt(CONFIG.year, 10);
    const pad2 = (n) => String(n).padStart(2, "0");

    setNativeValue(usnInput, CONFIG.usn.trim());

    const selects = Array.from(root.querySelectorAll("select")).filter(isVisible);
    const found = { day: null, month: null, year: null };
    selects.forEach((s) => {
      const k = classifySelect(s);
      if (k && !found[k]) found[k] = s;
    });
    if ((!found.day || !found.month || !found.year) && selects.length === 3) {
      found.day = found.day || selects[0];
      found.month = found.month || selects[1];
      found.year = found.year || selects[2];
    }

    let ok = false;
    if (found.day && found.month && found.year) {
      ok =
        selectOptionByCandidates(found.day, [String(d), pad2(d)], d) &&
        selectOptionByCandidates(found.month, [MONTH_NAMES[m], MONTH_SHORT[m], String(m), pad2(m)], m) &&
        selectOptionByCandidates(found.year, [String(y)], y);
    } else {
      const alt = root.querySelector('input[type="date"], input[type="password"]');
      if (alt && isVisible(alt)) {
        setNativeValue(alt, `${y}-${pad2(m)}-${pad2(d)}`);
        ok = true;
      }
    }

    if (!ok || !CONFIG.autoSubmit) return true;

    const last = Number(sessionStorage.getItem(COOLDOWN_KEY) || "0");
    if (Date.now() - last < COOLDOWN_MS) return true;
    sessionStorage.setItem(COOLDOWN_KEY, String(Date.now()));

    setTimeout(() => {
      const btn = findSubmitButton(root);
      if (btn) btn.click();
      else if (root.requestSubmit) root.requestSubmit();
      else root.submit();
    }, 20);

    return true;
  }

  if (!run()) {
    const obs = new MutationObserver(() => {
      if (run()) obs.disconnect();
    });
    obs.observe(document, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", () => {
      if (run()) obs.disconnect();
    }, { once: true });
    setTimeout(() => obs.disconnect(), 8000);
  }
})();
