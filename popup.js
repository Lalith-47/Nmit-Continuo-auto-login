(() => {
  "use strict";

  const DEFAULT_PROFILES = [
    {
      id: "lalith",
      name: "Lalith",
      usn: "1NT24CS143",
      day: "21",
      month: "6",
      year: "2006"
    }
  ];

  const DEFAULTS = {
    enabled: true,
    autoSubmit: true,
    activeProfileId: "lalith",
    profiles: DEFAULT_PROFILES,
    usn: "1NT24CS143",
    day: "21",
    month: "6",
    year: "2006"
  };

  const MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"
  ];
  const MONTH_SHORT = [
    "", "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"
  ];
  const AVATAR_COLORS = [
    "#2b2a8f", "#0f766e", "#7c3aed", "#c2410c", "#0369a1", "#be123c"
  ];

  const $ = (id) => document.getElementById(id);

  let state = { ...DEFAULTS, profiles: DEFAULT_PROFILES.map((p) => ({ ...p })) };
  let editingId = null;

  function setStatus(msg, isError = false) {
    const el = $("status");
    el.textContent = msg;
    el.className = isError ? "status error" : "status";
  }

  function updateHeaderBadge() {
    const badge = $("headerBadge");
    badge.textContent = state.enabled ? "ON" : "OFF";
    badge.className = state.enabled ? "header-badge" : "header-badge off";
  }

  function getInitials(name) {
    const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function getAvatarColor(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
  }

  function formatDob(p) {
    const m = parseInt(p.month, 10);
    return `${parseInt(p.day, 10)} ${MONTH_SHORT[m] || m} ${p.year}`;
  }

  function populateDobSelects() {
    const daySel = $("pDay");
    const monthSel = $("pMonth");
    const yearSel = $("pYear");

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

  function getActiveProfile() {
    return state.profiles.find((p) => p.id === state.activeProfileId) || state.profiles[0] || null;
  }

  function persistState(cb) {
    const active = getActiveProfile();
    const payload = {
      enabled: state.enabled,
      autoSubmit: state.autoSubmit,
      activeProfileId: active ? active.id : null,
      profiles: state.profiles,
      usn: active ? active.usn : DEFAULTS.usn,
      day: active ? String(active.day) : DEFAULTS.day,
      month: active ? String(active.month) : DEFAULTS.month,
      year: active ? String(active.year) : DEFAULTS.year
    };
    chrome.storage.sync.set(payload, () => {
      if (typeof cb === "function") cb(active);
    });
  }

  function renderProfiles() {
    const list = $("profileList");
    list.textContent = "";

    if (!state.profiles.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No profiles yet. Click + Add Profile above.";
      list.appendChild(empty);
      return;
    }

    state.profiles.forEach((profile) => {
      const isActive = profile.id === state.activeProfileId;

      const card = document.createElement("div");
      card.className = isActive ? "profile-card active" : "profile-card";
      card.setAttribute("role", "button");
      card.setAttribute("tabindex", "0");
      card.title = `Click to log in as ${profile.name}`;

      const avatar = document.createElement("div");
      avatar.className = "avatar";
      avatar.style.background = getAvatarColor(profile.name + profile.usn);
      avatar.textContent = getInitials(profile.name);

      const info = document.createElement("div");
      info.className = "profile-info";

      const nameRow = document.createElement("div");
      nameRow.className = "profile-name-row";

      const nameEl = document.createElement("span");
      nameEl.className = "profile-name";
      nameEl.textContent = profile.name;
      nameRow.appendChild(nameEl);

      if (isActive) {
        const pill = document.createElement("span");
        pill.className = "active-pill";
        pill.textContent = "Active";
        nameRow.appendChild(pill);
      }

      const metaEl = document.createElement("div");
      metaEl.className = "profile-meta";
      metaEl.textContent = `${profile.usn} • ${formatDob(profile)}`;

      info.appendChild(nameRow);
      info.appendChild(metaEl);

      const actions = document.createElement("div");
      actions.className = "profile-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "icon-btn";
      editBtn.title = `Edit ${profile.name}`;
      editBtn.textContent = "✎";
      editBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openForm(profile);
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn danger";
      delBtn.title = `Delete ${profile.name}`;
      delBtn.textContent = "×";
      delBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        deleteProfile(profile.id);
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      card.appendChild(avatar);
      card.appendChild(info);
      card.appendChild(actions);

      card.addEventListener("click", () => selectAndLogin(profile));
      card.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          selectAndLogin(profile);
        }
      });

      list.appendChild(card);
    });
  }

  function openForm(profile = null) {
    editingId = profile ? profile.id : null;
    $("formTitle").textContent = profile ? `Edit ${profile.name}` : "Add Profile";
    $("pName").value = profile ? profile.name : "";
    $("pUsn").value = profile ? profile.usn : "";
    $("pDay").value = profile ? String(parseInt(profile.day, 10)) : "1";
    $("pMonth").value = profile ? String(parseInt(profile.month, 10)) : "1";
    $("pYear").value = profile ? String(parseInt(profile.year, 10)) : "2006";
    $("profileFormCard").classList.add("open");
    $("pName").focus();
  }

  function closeForm() {
    editingId = null;
    $("profileFormCard").classList.remove("open");
  }

  function saveProfile() {
    const name = $("pName").value.trim();
    const usn = $("pUsn").value.trim().toUpperCase();
    const day = $("pDay").value;
    const month = $("pMonth").value;
    const year = $("pYear").value;

    if (!name) {
      setStatus("Enter a name for this profile.", true);
      $("pName").focus();
      return;
    }
    if (!usn) {
      setStatus("Enter a valid USN.", true);
      $("pUsn").focus();
      return;
    }

    if (editingId) {
      const idx = state.profiles.findIndex((p) => p.id === editingId);
      if (idx !== -1) {
        state.profiles[idx] = { id: editingId, name, usn, day, month, year };
      }
      setStatus(`Updated ${name}.`);
    } else {
      const id = `p_${Date.now().toString(36)}`;
      state.profiles.push({ id, name, usn, day, month, year });
      state.activeProfileId = id;
      setStatus(`Added ${name}.`);
    }

    closeForm();
    renderProfiles();
    persistState();
  }

  function deleteProfile(id) {
    const target = state.profiles.find((p) => p.id === id);
    if (!target) return;
    state.profiles = state.profiles.filter((p) => p.id !== id);
    if (state.activeProfileId === id) {
      state.activeProfileId = state.profiles[0] ? state.profiles[0].id : null;
    }
    if (editingId === id) closeForm();
    renderProfiles();
    persistState(() => setStatus(`Removed ${target.name}.`));
  }

  function selectAndLogin(profile) {
    state.activeProfileId = profile.id;
    renderProfiles();
    persistState(() => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab || !tab.id) {
          openPortal();
          return;
        }
        chrome.tabs.sendMessage(
          tab.id,
          { type: "NMIT_FILL_AND_LOGIN", profile },
          (res) => {
            if (chrome.runtime.lastError) {
              // Active tab isn't the portal yet — open it directly and auto-login will fire
              setStatus(`Opening portal as ${profile.name}…`);
              openPortal();
              return;
            }
            if (res && res.ok) {
              setStatus(
                res.submitted
                  ? `Logging in as ${profile.name}…`
                  : `Filled ${profile.name} (${res.reason || "ready"}).`
              );
            } else {
              setStatus((res && res.reason) || "Could not fill form.", true);
            }
          }
        );
      });
    });
  }

  function openPortal() {
    chrome.tabs.create({ url: chrome.runtime.getURL("portal.html") });
  }

  function loadState() {
    chrome.storage.sync.get(DEFAULTS, (items) => {
      let profiles = Array.isArray(items.profiles) && items.profiles.length > 0
        ? items.profiles
        : null;

      // Migrate seamlessly if upgrading from single-profile v1.0.0
      if (!profiles) {
        profiles = [
          {
            id: "lalith",
            name: "Lalith",
            usn: items.usn || DEFAULTS.usn,
            day: String(items.day || DEFAULTS.day),
            month: String(items.month || DEFAULTS.month),
            year: String(items.year || DEFAULTS.year)
          }
        ];
      }

      state = {
        enabled: items.enabled !== undefined ? Boolean(items.enabled) : true,
        autoSubmit: items.autoSubmit !== undefined ? Boolean(items.autoSubmit) : true,
        profiles,
        activeProfileId:
          profiles.some((p) => p.id === items.activeProfileId)
            ? items.activeProfileId
            : profiles[0].id
      };

      $("enabled").checked = state.enabled;
      $("autoSubmit").checked = state.autoSubmit;
      updateHeaderBadge();
      renderProfiles();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    populateDobSelects();
    loadState();

    $("toggleAddBtn").addEventListener("click", () => {
      if ($("profileFormCard").classList.contains("open") && !editingId) {
        closeForm();
      } else {
        openForm(null);
      }
    });
    $("saveProfileBtn").addEventListener("click", saveProfile);
    $("cancelFormBtn").addEventListener("click", closeForm);
    $("openPortalBtn").addEventListener("click", openPortal);

    $("enabled").addEventListener("change", () => {
      state.enabled = $("enabled").checked;
      updateHeaderBadge();
      persistState(() => setStatus(state.enabled ? "Auto-login enabled." : "Auto-login paused."));
    });
    $("autoSubmit").addEventListener("change", () => {
      state.autoSubmit = $("autoSubmit").checked;
      persistState(() => setStatus(state.autoSubmit ? "Auto-submit enabled." : "Auto-submit paused."));
    });
  });
})();
