# NMIT Parent Portal Auto-Login (Brave Extension)

Automatically fills your **USN** and **Date of Birth** on `https://nmitparents.contineo.in/index.php` (and any `nmitparents*.contineo.in` subdomain) and clicks **LOGIN** for you.

## Configuration
Before using the extension, open the extension popup and enter your **USN** and **Date of Birth**. You can change these anytime, or toggle auto-login / auto-submit on or off, from the extension popup.

For the standalone userscript, edit the `CONFIG` block at the top of `nmit-autologin.user.js` with your details before installing.

---

## Install on Desktop Brave
1. Open Brave and navigate to `brave://extensions`.
2. Turn on **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this folder:
   `/home/lalith/Projects/Brave Extension`
4. Open the portal via the NMIT site (`https://nitte.edu.in/nmit/` → **Parent Portal**) — or click the extension icon and choose **Open Parent Portal**.

> **Note:** Visiting `https://nmitparents.contineo.in/index.php` directly without a session cookie redirects to `https://nitte.edu.in/nmit/` because Contineo expects a POST `parentkey` token from the NMIT homepage. The popup's **Open Parent Portal** button handles this for you in one click.

---

## Install on Android (Brave Browser)
Brave for Android has started rolling out experimental extension support (Manifest V3 & V2) in **Brave Nightly / Beta**:
1. Install **Brave Nightly** or **Brave Beta** on Android.
2. Open `brave://flags` and search for **`#brave-android-extensions`**.
3. Set it to **Enabled** and relaunch Brave.
4. Go to `brave://extensions`, enable **Developer mode**, and load the extension once unpacked/packaged loading is available on your build.

### Alternative for Android (works immediately)
If your current stable Brave Android build does not yet expose `brave://extensions` loading:
- A standalone userscript is included: [`nmit-autologin.user.js`](nmit-autologin.user.js).
- It can be installed in any userscript manager (such as **Tampermonkey** or **Violentmonkey**) in a Chromium/Firefox Android browser that supports extensions.

---

## Safety Features
- **No infinite loops:** Uses a 15-second `sessionStorage` cooldown after auto-submitting.
- **Error-aware:** If the page shows an invalid-credentials/error message, it still fills your details but pauses auto-submit.
- **CAPTCHA-safe:** If a CAPTCHA is present, it fills your details and lets you complete the verification manually.
- **Flexible field matching:** Works with full month names (`June`), abbreviations (`Jun`), numeric values (`6` / `06`), hidden `passwd` fields updated via `change` events (e.g., `putdob()`), and `<input type="date">` / `<input type="password">` fallbacks.
