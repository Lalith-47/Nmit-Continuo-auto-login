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

  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];

  const $ = (id) => document.getElementById(id);

  function setStatus(msg, isError = false) {
    const el = $("status");
    el.textContent = msg;
    el.className = isError ? "status error" : "status";
  }

  function populateDobSelects() {
    const daySel = $("day");
    const monthSel = $("month");
    const yearSel = $("year");

    for (let d = 1; d <= 31; d++) {
      const opt = document.createElement("option");
      opt.value = String(d);
      opt.textContent = String(d);
      daySel.appendChild(opt);
    }

    MONTHS.forEach((name, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx + 1);
      opt.textContent = name;
      monthSel.appendChild(opt);
    });

    const currentYear = new Date().getFullYear();
    for (let y = currentYear; y >= 1985; y--) {
      const opt = document.createElement("option");
      opt.value = String(y);
      opt.textContent = String(y);
      yearSel.appendChild(opt);
    }
  }

  function loadSettings() {
    chrome.storage.sync.get(DEFAULTS, (items) => {
      const cfg = { ...DEFAULTS, ...items };
      $("enabled").checked = Boolean(cfg.enabled);
      $("autoSubmit").checked = Boolean(cfg.autoSubmit);
      $("usn").value = cfg.usn || "";
      if (cfg.day) $("day").value = String(parseInt(cfg.day, 10));
      if (cfg.month) $("month").value = String(parseInt(cfg.month, 10));
      if (cfg.year) $("year").value = String(parseInt(cfg.year, 10));
    });
  }

  function saveSettings(cb) {
    const cfg = {
      enabled: $("enabled").checked,
      autoSubmit: $("autoSubmit").checked,
      usn: $("usn").value.trim().toUpperCase(),
      day: $("day").value,
      month: $("month").value,
      year: $("year").value
    };
    if (!cfg.usn) {
      setStatus("Please enter a valid USN.", true);
      return;
    }
    chrome.storage.sync.set(cfg, () => {
      setStatus("Settings saved.");
      if (typeof cb === "function") cb(cfg);
    });
  }

  function fillNow() {
    saveSettings(() => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id) {
          setStatus("No active tab found.", true);
          return;
        }
        chrome.tabs.sendMessage(tab.id, { type: "NMIT_FILL_AND_LOGIN" }, (res) => {
          if (chrome.runtime.lastError) {
            setStatus("Open the NMIT Parent Portal tab first.", true);
            return;
          }
          if (res && res.ok) {
            setStatus(res.submitted ? "Filled & logging in!" : `Filled (${res.reason || "ready"}).`);
          } else {
            setStatus((res && res.reason) || "Could not fill login form.", true);
          }
        });
      });
    });
  }

  function openPortal() {
    chrome.tabs.create({ url: chrome.runtime.getURL("portal.html") });
  }

  document.addEventListener("DOMContentLoaded", () => {
    populateDobSelects();
    loadSettings();
    $("saveBtn").addEventListener("click", () => saveSettings());
    $("fillNowBtn").addEventListener("click", fillNow);
    $("openPortalBtn").addEventListener("click", openPortal);
    $("enabled").addEventListener("change", () => saveSettings());
    $("autoSubmit").addEventListener("change", () => saveSettings());
  });
})();
