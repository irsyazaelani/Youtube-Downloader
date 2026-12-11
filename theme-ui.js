/**
 * ZaeLabs Aura UI Sheet, Activity Log & Toast Helper
 */
(function () {
  const sheet = document.getElementById("themeSheet");
  const backdrop = document.getElementById("themeSheetBackdrop");
  const closeBtn = document.getElementById("themeSheetCloseBtn");
  const kickerEl = document.getElementById("themeSheetKicker");
  const titleEl = document.getElementById("themeSheetTitle");
  const bodyEl = document.getElementById("themeSheetBody");
  const toastEl = document.getElementById("themeToast");
  const notifBtn = document.getElementById("themeNotifBtn");
  const notifDot = document.getElementById("themeNotifDot");
  const menuBtn = document.getElementById("themeMenuBtn");

  const activityLog = [];
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl || !message) return;
    toastEl.textContent = message;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("is-visible");
    }, 2600);
  }

  function openSheet(kicker, title, html) {
    if (!sheet || !backdrop) return;
    if (kickerEl) kickerEl.textContent = kicker || "";
    if (titleEl) titleEl.textContent = title || "";
    if (bodyEl) bodyEl.innerHTML = html || "";
    sheet.classList.add("is-open");
    backdrop.classList.add("is-open");
    sheet.setAttribute("aria-hidden", "false");
    backdrop.setAttribute("aria-hidden", "false");
  }

  function closeSheet() {
    if (!sheet || !backdrop) return;
    sheet.classList.remove("is-open");
    backdrop.classList.remove("is-open");
    sheet.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("aria-hidden", "true");
  }

  function logActivity(text) {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    activityLog.unshift({ time, text });
    if (activityLog.length > 25) activityLog.pop();
    if (notifDot) notifDot.hidden = false;
  }

  if (closeBtn) closeBtn.addEventListener("click", closeSheet);
  if (backdrop) backdrop.addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeSheet();
  });

  if (notifBtn) {
    notifBtn.addEventListener("click", () => {
      if (notifDot) notifDot.hidden = true;
      const itemsHtml = activityLog.length
        ? activityLog
            .map(
              (item) =>
                `<div style="padding:12px 14px;margin-bottom:8px;border-radius:16px;background:rgba(255,255,255,0.78);border:1px solid rgba(31,35,41,0.08);font-size:13px;">
                  <div style="font-weight:600;color:#1f2329;">${escapeHtml(item.text)}</div>
                  <div style="font-size:11.5px;color:#5e6773;margin-top:3px;">${escapeHtml(item.time)}</div>
                </div>`
            )
            .join("")
        : `<p style="color:#5e6773;font-size:13.5px;">Belum ada aktivitas di sesi ini.</p>`;
      openSheet("Session", "Activity Log", itemsHtml);
    });
  }

  if (menuBtn) {
    menuBtn.addEventListener("click", () => {
      openSheet(
        "About System",
        "ZaeLabs Media Suite",
        `<div style="display:flex;flex-direction:column;gap:12px;font-size:13.5px;color:#3d4450;">
          <div style="padding:14px 16px;border-radius:18px;background:rgba(255,255,255,0.78);border:1px solid rgba(31,35,41,0.08);">
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#6c7484;margin-bottom:4px;">Core Engine</div>
            <div style="font-weight:600;font-size:15px;color:#1f2329;">ZaeCore Engine v2.4</div>
            <div style="font-size:12.5px;color:#5e6773;margin-top:2px;">Multi-Resolution YouTube Stream Resolver</div>
          </div>
          <div style="padding:14px 16px;border-radius:18px;background:rgba(255,255,255,0.78);border:1px solid rgba(31,35,41,0.08);">
            <div style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;color:#6c7484;margin-bottom:6px;">Capabilities</div>
            <div style="line-height:1.65;color:#2c313a;">
              &bull; Selectable Resolutions (360p, 480p, 720p HD, 1080p+)<br/>
              &bull; High-Bitrate Audio Extraction (M4A / WEBM)<br/>
              &bull; YouTube Shorts &amp; Full Video Preview<br/>
              &bull; One-Click HD Thumbnail Saver
            </div>
          </div>
          <div style="padding:12px 16px;border-radius:18px;background:rgba(255,255,255,0.55);border:1px solid rgba(31,35,41,0.06);font-size:12px;color:#5e6773;display:flex;justify-content:space-between;align-items:center;">
            <span>Edition</span>
            <strong style="color:#1f2329;">ZaeLabs • YouTube</strong>
          </div>
        </div>`
      );
    });
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  window.AuraThemeUI = {
    toast: showToast,
    openSheet,
    closeSheet,
    logActivity,
    escapeHtml,
  };
})();
