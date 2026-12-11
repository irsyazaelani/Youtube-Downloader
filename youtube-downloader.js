/**
 * ZaeLabs YouTube Downloader Controller
 */
(function () {
  const STORAGE_KEY = "zaelabs_yt_history_v1";
  const DOWNLOADS_KEY = "zaelabs_yt_downloads_v1";

  const el = {
    serverDot: document.getElementById("serverDot"),
    serverStatusText: document.getElementById("serverStatusText"),
    openFolderBtn: document.getElementById("openFolderBtn"),
    openSavedFolderBtn: document.getElementById("openSavedFolderBtn"),
    errorBanner: document.getElementById("errorBanner"),
    errorText: document.getElementById("errorText"),
    dismissErrorBtn: document.getElementById("dismissErrorBtn"),
    idleView: document.getElementById("idleView"),
    loadingView: document.getElementById("loadingView"),
    resultView: document.getElementById("resultView"),
    resultLayout: document.getElementById("resultLayout"),
    modeGrid: document.getElementById("modeGrid"),
    activeModePill: document.getElementById("activeModePill"),
    stageStatusChip: document.getElementById("stageStatusChip"),
    resetStageBtn: document.getElementById("resetStageBtn"),
    loadingPromptEcho: document.getElementById("loadingPromptEcho"),
    loadingTitle: document.getElementById("loadingTitle"),
    loadingSub: document.getElementById("loadingSub"),
    progressWrap: document.getElementById("progressWrap"),
    progressFill: document.getElementById("progressFill"),
    progressPct: document.getElementById("progressPct"),
    progressSpeed: document.getElementById("progressSpeed"),
    cancelJobBtn: document.getElementById("cancelJobBtn"),
    resultPromptEcho: document.getElementById("resultPromptEcho"),
    mediaPreviewBox: document.getElementById("mediaPreviewBox"),
    creatorAvatar: document.getElementById("creatorAvatar"),
    creatorName: document.getElementById("creatorName"),
    creatorHandle: document.getElementById("creatorHandle"),
    thumbDownloadBtn: document.getElementById("thumbDownloadBtn"),
    resultCaption: document.getElementById("resultCaption"),
    statViews: document.getElementById("statViews"),
    statLikes: document.getElementById("statLikes"),
    statDuration: document.getElementById("statDuration"),
    formatTabs: document.getElementById("formatTabs"),
    qualityGroup: document.getElementById("qualityGroup"),
    downloadBtn: document.getElementById("downloadBtn"),
    pinCurrentBtn: document.getElementById("pinCurrentBtn"),
    downloadReadyBox: document.getElementById("downloadReadyBox"),
    savedFileName: document.getElementById("savedFileName"),
    savedFileMeta: document.getElementById("savedFileMeta"),
    saveFileLink: document.getElementById("saveFileLink"),
    historyList: document.getElementById("historyList"),
    clearHistoryBtn: document.getElementById("clearHistoryBtn"),
    urlInput: document.getElementById("urlInput"),
    pasteBtn: document.getElementById("pasteBtn"),
    inspectBtn: document.getElementById("inspectBtn"),
  };

  const MODE_LABELS = {
    video: "Video MP4",
    audio: "Audio",
    shorts: "YouTube Shorts",
    thumbnail: "HD Thumbnail",
  };

  const state = {
    mode: "video",
    filter: "all",
    currentData: null,
    selectedQuality: null,
    activeJobId: null,
    pollTimer: null,
    history: loadJson(STORAGE_KEY),
    downloads: loadJson(DOWNLOADS_KEY),
  };

  const toast = (m) => window.AuraThemeUI?.toast?.(m);
  const logActivity = (m) => window.AuraThemeUI?.logActivity?.(m);
  const escapeHtml = (s) =>
    String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const proxyImg = (u) => (u ? `/api/proxy?url=${encodeURIComponent(u)}` : "");

  function loadJson(key) {
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; }
  }
  function saveJson(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list.slice(0, 20))); } catch {}
  }

  function showError(msg) {
    if (!el.errorBanner || !el.errorText) return;
    el.errorText.textContent = msg;
    el.errorBanner.classList.remove("hidden");
  }
  function clearError() { el.errorBanner?.classList.add("hidden"); }

  function setStage(stage) {
    el.idleView.classList.toggle("hidden", stage !== "idle");
    el.loadingView.classList.toggle("hidden", stage !== "loading");
    el.resultView.classList.toggle("hidden", stage !== "result");
  }

  function formatCompact(num) {
    const n = Number(num || 0);
    if (!n) return "--";
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(n);
  }

  function openDownloadLibrary() {
    if (!window.AuraThemeUI?.openSheet) return;
    const listHtml = state.downloads.length
      ? state.downloads
          .map(
            (d) => `
          <div style="display:flex;align-items:center;gap:12px;padding:12px;margin-bottom:10px;border-radius:16px;background:rgba(255,255,255,0.78);border:1px solid rgba(31,35,41,0.08);">
            ${d.cover ? `<img src="${proxyImg(d.cover)}" alt="" style="width:54px;height:36px;border-radius:10px;object-fit:cover;flex-shrink:0;" />` : ""}
            <div style="min-width:0;flex:1;">
              <div style="font-size:13px;font-weight:600;color:#1f2329;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(d.filename)}</div>
              <div style="font-size:11.5px;color:#5e6773;margin-top:2px;">${escapeHtml(d.label)} &bull; ${escapeHtml(d.time)}</div>
            </div>
            <a href="${escapeHtml(d.downloadUrl)}" target="_blank" rel="noopener noreferrer" download="${escapeHtml(d.filename)}"
               style="padding:6px 12px;border-radius:999px;background:#1f2329;color:#ffffff;font-size:12px;font-weight:500;text-decoration:none;flex-shrink:0;">
              Save
            </a>
          </div>`
          )
          .join("") +
        `<button type="button" id="clearLibraryBtn" style="width:100%;margin-top:6px;padding:10px;border-radius:999px;border:1px solid rgba(31,35,41,0.12);background:rgba(255,255,255,0.65);color:#5e6773;font-size:12.5px;font-weight:600;cursor:pointer;">Clear Library</button>`
      : `<div style="text-align:center;padding:32px 12px;color:#5e6773;font-size:13.5px;">
           Belum ada file yang diunduh.<br/>Video atau audio YouTube yang kamu download akan tersimpan di sini.
         </div>`;

    window.AuraThemeUI.openSheet("Library", "Saved Downloads", listHtml);

    const clearBtn = document.getElementById("clearLibraryBtn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.downloads = [];
        saveJson(DOWNLOADS_KEY, state.downloads);
        openDownloadLibrary();
        toast("Download library cleared");
      });
    }
  }

  function renderHistory() {
    if (!el.historyList) return;
    el.historyList.innerHTML = "";
    [...state.history].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned)).forEach((item) => {
      const row = document.createElement("div");
      const left = document.createElement("div");
      left.style.cssText = "display:flex;align-items:center;gap:12px;min-width:0;flex:1;cursor:pointer;";
      const thumb = document.createElement("img");
      thumb.src = item.cover ? proxyImg(item.cover) : "";
      thumb.alt = "";
      thumb.onerror = () => { thumb.style.display = "none"; };
      const meta = document.createElement("div");
      meta.style.cssText = "min-width:0;flex:1;";
      const title = document.createElement("div");
      title.style.cssText = "font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
      title.textContent = (item.pinned ? "★ " : "") + (item.title || item.url);
      const sub = document.createElement("div");
      sub.style.cssText = "font-size:12px;color:#5e6773;";
      sub.textContent = `${item.channel || "YouTube"} • ${item.duration || ""}`;
      meta.append(title, sub);
      left.append(thumb, meta);
      left.addEventListener("click", () => { el.urlInput.value = item.url; inspectUrl(item.url); });
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.textContent = "Load";
      loadBtn.addEventListener("click", () => { el.urlInput.value = item.url; inspectUrl(item.url); });
      row.append(left, loadBtn);
      el.historyList.appendChild(row);
    });
  }

  function addToHistory(data, pinned = false) {
    const existing = state.history.find((h) => h.url === data.url);
    if (existing) {
      if (pinned) existing.pinned = !existing.pinned;
      existing.title = data.title;
      existing.cover = data.cover;
    } else {
      state.history.unshift({
        url: data.url,
        title: data.title,
        cover: data.cover,
        channel: data.creator?.name || "YouTube",
        duration: data.stats?.duration || "",
        pinned: Boolean(pinned),
      });
    }
    saveJson(STORAGE_KEY, state.history);
    renderHistory();
    updatePinButton();
  }

  function updatePinButton() {
    if (!el.pinCurrentBtn || !state.currentData) return;
    const found = state.history.find((h) => h.url === state.currentData.url);
    el.pinCurrentBtn.textContent = found && found.pinned ? "Pinned ★" : "Pin";
  }

  async function checkHealth() {
    try {
      const res = await fetch("/api/health");
      const json = await res.json();
      if (json.ok) {
        el.serverDot.className = "status-dot is-online";
        el.serverStatusText.textContent = "Engine ready";
        return;
      }
    } catch {}
    el.serverDot.className = "status-dot is-offline";
    el.serverStatusText.textContent = "Server offline";
  }

  function renderQualityOptions() {
    if (!state.currentData) return;
    const all = state.currentData.qualities || [];
    const filtered = state.filter === "all" ? all : all.filter((q) => q.type === state.filter);

    if (!filtered.length) {
      el.qualityGroup.innerHTML = `<div style="grid-column:1/-1;font-size:13px;color:#5e6773;padding:8px 2px;">Tidak ada format untuk kategori ini.</div>`;
      state.selectedQuality = null;
      return;
    }

    if (!state.selectedQuality || !filtered.some((q) => q.id === state.selectedQuality.id)) {
      state.selectedQuality = filtered[0];
    }

    el.qualityGroup.innerHTML = "";
    filtered.forEach((q) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "quality-pill" + (state.selectedQuality?.id === q.id ? " is-active" : "");
      btn.innerHTML = `<span>${escapeHtml(q.label)}</span><span class="q-badge">${escapeHtml(q.badge || q.ext.toUpperCase())}</span>`;
      btn.addEventListener("click", () => {
        state.selectedQuality = q;
        el.qualityGroup.querySelectorAll(".quality-pill").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
      el.qualityGroup.appendChild(btn);
    });
  }

  function renderResult(data) {
    state.currentData = data;
    state.filter = state.mode === "audio" ? "audio" : "all";

    el.formatTabs.querySelectorAll(".format-tab-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.filter === state.filter);
    });

    el.resultLayout.classList.toggle("is-short", Boolean(data.is_short));
    el.resultPromptEcho.textContent = data.url;
    el.activeModePill.textContent = data.is_short ? "YouTube Shorts" : (MODE_LABELS[state.mode] || "Video MP4");
    el.stageStatusChip.textContent = `${(data.qualities || []).length} formats available`;

    // Clean embedded YouTube preview
    el.mediaPreviewBox.innerHTML = "";
    if (state.mode === "thumbnail") {
      const img = document.createElement("img");
      img.src = proxyImg(data.hd_thumb || data.cover);
      img.alt = data.title || "YouTube Thumbnail";
      el.mediaPreviewBox.appendChild(img);
    } else {
      const iframe = document.createElement("iframe");
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(data.id)}?rel=0`;
      iframe.title = data.title || "YouTube Preview";
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      el.mediaPreviewBox.appendChild(iframe);
    }

    const chName = data.creator?.name || "YouTube Channel";
    el.creatorName.textContent = chName;
    el.creatorHandle.textContent = data.creator?.handle || "@youtube";
    el.creatorAvatar.textContent = chName.charAt(0).toUpperCase();

    el.thumbDownloadBtn.href = proxyImg(data.hd_thumb || data.cover);
    el.thumbDownloadBtn.setAttribute("download", `youtube_thumb_${data.id}.jpg`);

    el.resultCaption.textContent = data.title || "Untitled Video";
    el.statViews.textContent = formatCompact(data.stats?.views);
    el.statLikes.textContent = formatCompact(data.stats?.likes);
    el.statDuration.textContent = data.stats?.duration || "--";

    state.selectedQuality = null;
    renderQualityOptions();

    el.downloadReadyBox.classList.add("hidden");
    el.downloadBtn.disabled = !(data.qualities && data.qualities.length);
    addToHistory(data, false);
    setStage("result");
    logActivity(`Inspected "${data.title?.slice(0, 32) || data.id}"`);
  }

  async function inspectUrl(rawUrl) {
    const url = (rawUrl || el.urlInput.value || "").trim();
    if (!url) { showError("Paste link YouTube dulu."); el.urlInput.focus(); return; }
    clearError();
    el.loadingPromptEcho.textContent = url;
    el.loadingTitle.textContent = "Inspecting YouTube video";
    el.loadingSub.textContent = "Checking 1080p, 720p, 480p, 360p, and audio streams...";
    el.progressWrap.classList.add("hidden");
    setStage("loading");

    try {
      const res = await fetch("/api/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, mode: state.mode }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || "Gagal memproses link YouTube.");
      renderResult(json.data);
    } catch (err) {
      setStage("idle");
      showError(err.message || "Gagal terhubung ke server.");
    }
  }

  function recordAndTriggerDownload(filename, label, url) {
    el.savedFileName.textContent = filename;
    el.savedFileMeta.textContent = `${label} • Ready`;
    el.saveFileLink.href = url;
    el.saveFileLink.target = "_blank";
    el.saveFileLink.rel = "noopener noreferrer";
    el.saveFileLink.setAttribute("download", filename);
    el.downloadReadyBox.classList.remove("hidden");
    el.stageStatusChip.textContent = "Download Ready";

    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    state.downloads.unshift({
      filename,
      label,
      downloadUrl: url,
      cover: state.currentData?.cover || "",
      time,
    });
    saveJson(DOWNLOADS_KEY, state.downloads);

    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    toast("Mengunduh file...");
    logActivity(`Downloaded ${filename}`);
  }

  async function startDownload() {
    if (!state.currentData || !state.selectedQuality) return;
    const q = state.selectedQuality;
    const filename = `youtube_${state.currentData.id}_${q.height ? q.height + "p" : "audio"}.${q.ext}`;

    // Local merged download for high-res adaptive streams when running locally with ffmpeg
    if (state.currentData.can_local_download && q.needs_merge) {
      clearError();
      el.loadingPromptEcho.textContent = state.currentData.url;
      el.loadingTitle.textContent = `Downloading ${q.label}`;
      el.loadingSub.textContent = "Merging HD video + audio locally...";
      el.progressWrap.classList.remove("hidden");
      el.progressFill.style.width = "4%";
      el.progressPct.textContent = "0.0%";
      el.progressSpeed.textContent = "Starting...";
      setStage("loading");

      try {
        const res = await fetch("/api/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            source_url: state.currentData.url,
            video_id: state.currentData.id,
            title: state.currentData.title,
            format_id: q.format_id,
            type: q.type,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "Download gagal dimulai.");
        state.activeJobId = json.job_id;
        pollJob(json.job_id, q.label);
      } catch (err) {
        setStage("result");
        showError(err.message || "Download gagal.");
      }
      return;
    }

    recordAndTriggerDownload(filename, q.label, q.url);
  }

  function pollJob(jobId, label) {
    clearInterval(state.pollTimer);
    state.pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/job/${jobId}`);
        const json = await res.json();
        if (!json.ok || !json.job) return;
        const job = json.job;
        const pct = Number(job.pct || 0);
        el.progressFill.style.width = `${pct}%`;
        el.progressPct.textContent = `${pct.toFixed(1)}%`;
        el.progressSpeed.textContent = job.speed || "--";

        if (job.status === "done") {
          clearInterval(state.pollTimer);
          state.activeJobId = null;
          setStage("result");
          recordAndTriggerDownload(job.filename, `${label} (${job.filesize})`, job.download_url);
        } else if (job.status === "error") {
          clearInterval(state.pollTimer);
          state.activeJobId = null;
          setStage("result");
          showError(job.error || "Download gagal.");
        } else if (job.status === "cancelled") {
          clearInterval(state.pollTimer);
          state.activeJobId = null;
          setStage("result");
          toast("Download dibatalkan");
        }
      } catch {
        clearInterval(state.pollTimer);
        setStage("result");
        showError("Koneksi ke server terputus.");
      }
    }, 350);
  }

  el.modeGrid?.querySelectorAll(".mode-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode || "video";
      el.modeGrid.querySelectorAll(".mode-card").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      if (el.activeModePill) el.activeModePill.textContent = MODE_LABELS[state.mode] || "Video MP4";
    });
  });

  el.formatTabs?.querySelectorAll(".format-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filter = btn.dataset.filter || "all";
      el.formatTabs.querySelectorAll(".format-tab-btn").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      renderQualityOptions();
    });
  });

  el.pasteBtn?.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) { el.urlInput.value = text.trim(); toast("Link pasted"); }
    } catch { el.urlInput.focus(); toast("Tekan Ctrl+V di kolom input"); }
  });

  el.inspectBtn?.addEventListener("click", () => inspectUrl());
  el.urlInput?.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); inspectUrl(); } });
  el.downloadBtn?.addEventListener("click", startDownload);
  el.dismissErrorBtn?.addEventListener("click", clearError);

  el.cancelJobBtn?.addEventListener("click", async () => {
    if (state.activeJobId) {
      try { await fetch(`/api/job/${state.activeJobId}/cancel`, { method: "POST" }); } catch {}
    } else {
      setStage("result");
    }
  });

  el.resetStageBtn?.addEventListener("click", () => {
    clearInterval(state.pollTimer);
    state.activeJobId = null;
    state.currentData = null;
    clearError();
    el.mediaPreviewBox.innerHTML = "";
    el.downloadReadyBox.classList.add("hidden");
    setStage("idle");
  });

  el.pinCurrentBtn?.addEventListener("click", () => {
    if (!state.currentData) return;
    addToHistory(state.currentData, true);
    toast("Pin diperbarui");
  });

  el.clearHistoryBtn?.addEventListener("click", () => {
    state.history = [];
    saveJson(STORAGE_KEY, state.history);
    renderHistory();
    toast("Riwayat dibersihkan");
  });

  el.openFolderBtn?.addEventListener("click", openDownloadLibrary);
  el.openSavedFolderBtn?.addEventListener("click", openDownloadLibrary);

  renderHistory();
  checkHealth();
})();
