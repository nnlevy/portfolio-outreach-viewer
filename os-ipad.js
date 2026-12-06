
(() => {
  const hashParams = new URLSearchParams(location.hash.replace(/^#/, ""));
  if (hashParams.get("key")) {
    try { localStorage.setItem("qb_nir_sync_key", hashParams.get("key")); } catch {}
    history.replaceState(null, "", location.pathname + location.search);
  }
  const getSyncKey = () => {
    try { return localStorage.getItem("qb_nir_sync_key") || ""; } catch { return ""; }
  };

  let state = { items: [], fleet: {} };
  let surfIdx = 0;
  let idleTimer = null;
  let saverOpen = false;
  const IDLE_MS = 45000;

  async function requestWakeLock() {
    try {
      if ("wakeLock" in navigator) await navigator.wakeLock.request("screen");
    } catch {}
  }

  function isPending(it) {
    if (it.status === "done") return false;
    if (it.snoozed_until && Date.parse(it.snoozed_until) > Date.now()) return false;
    return true;
  }

  function apiHeaders() {
    const h = { "Content-Type": "application/json" };
    const k = getSyncKey();
    if (k) h["X-Nir-Sync-Token"] = k;
    return h;
  }

  async function loadQueue() {
    try {
      const base = location.hostname.endsWith("github.io") ? "https://quizbiz.org" : "";
      const r = await fetch(base + "/api/os/only-nir", { credentials: "include", headers: apiHeaders() });
      if (r.ok) {
        const d = await r.json();
        state = d;
        renderDeck();
        renderSaverCard();
      }
    } catch {}
  }

  async function mutateTask(action, payload) {
    try {
      const base = location.hostname.endsWith("github.io") ? "https://quizbiz.org" : "";
      const r = await fetch(base + "/api/os/only-nir", {
        method: "POST",
        credentials: "include",
        headers: apiHeaders(),
        body: JSON.stringify({ action, ...payload }),
      });
      if (r.ok) {
        state = await r.json();
        renderDeck();
        renderSaverCard();
      }
    } catch {}
  }

  function renderDeck() {
    const items = state.items || [];
    const openItems = items.filter(isPending);
    const orb = document.getElementById("top-orb");
    if (orb) orb.classList.toggle("urgent", openItems.length > 0);
    const cnt = document.getElementById("only-nir-count");
    if (cnt) cnt.textContent = openItems.length ? `${openItems.length} waiting on Nir` : "All clear ✓";

    const list = document.getElementById("task-list");
    if (list) {
      const ordered = [...openItems, ...items.filter(i => !isPending(i))];
      list.innerHTML = ordered.map(it => {
        const pending = isPending(it);
        return `<div class="task-card ${pending ? "" : "is-done"}">
          <div class="task-meta">
            <div><span class="badge ${it.priority}">${it.priority}</span><span style="font-size:13px;color:#94a3b8">${it.category || "Owner Action"} · ${it.eta || "1 min"}</span></div>
            <div class="task-title">${escapeHtml(it.title)}</div>
            <div class="task-why">${escapeHtml(it.why_only_nir || "")}</div>
          </div>
          <div class="task-btns">
            ${it.action_url ? `<a class="btn primary" href="${escapeAttr(it.action_url)}" target="_blank" rel="noopener">${escapeHtml(it.action_label || "Open ↗")}</a>` : ""}
            ${pending
              ? `<button class="btn done" data-act="done" data-id="${escapeAttr(it.id)}">Done ✓</button>
                 <button class="btn" data-act="snooze" data-id="${escapeAttr(it.id)}">Snooze 4h</button>`
              : `<button class="btn" data-act="reopen" data-id="${escapeAttr(it.id)}">Reopen</button>`}
          </div>
        </div>`;
      }).join("");
    }

    const fl = state.fleet || {};
    const fbox = document.getElementById("fleet-stats");
    if (fbox) {
      fbox.innerHTML = `
        <div class="stat-row"><span>Ora AX 100/100 Live Domains</span><strong>${fl.oraAxLive || 18} / 68</strong></div>
        <div class="stat-row"><span>#1 Revenue-Truth Earner</span><strong>watershortcut.com (${fl.wsClicks || 28} clicks / 28d)</strong></div>
        <div class="stat-row"><span>#1 Next-Up Domain</span><strong>fixac.co (OpenAPI 200 · fix_first)</strong></div>
        <div class="stat-row"><span>Compute Queue (Doba + Ozer)</span><strong>${fl.leasedJobs ?? 0} running · ${fl.queuedJobs ?? 0} queued</strong></div>
      `;
    }
  }

  function renderSaverCard() {
    const openItems = (state.items || []).filter(isPending);
    const box = document.getElementById("saver-card");
    if (!box) return;
    if (!openItems.length) {
      box.className = "saver-surf-card all-clear";
      box.innerHTML = `<div class="kicker" style="color:#86efac">ZERO OWNER BLOCKERS</div>
        <div class="saver-surf-title">All Only-Nir tasks are complete ✓</div>
        <div class="saver-surf-why">Ozer (Home Office) and Doba (Living Room TV) are compounding autonomously across 68 domains.</div>`;
      return;
    }
    const it = openItems[surfIdx % openItems.length];
    box.className = "saver-surf-card";
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span class="kicker">⚡ ONLY NIR CAN DO THIS · ${escapeHtml(it.priority)} (${surfIdx % openItems.length + 1} of ${openItems.length})</span>
        <span style="color:#fde68a;font-weight:700">${escapeHtml(it.eta || "30 sec")}</span>
      </div>
      <div class="saver-surf-title">${escapeHtml(it.title)}</div>
      <div class="saver-surf-why">${escapeHtml(it.why_only_nir || "")}</div>
      <div class="task-btns">
        ${it.action_url ? `<a class="btn primary" href="${escapeAttr(it.action_url)}" target="_blank" rel="noopener">${escapeHtml(it.action_label || "Open Now ↗")}</a>` : ""}
        <button class="btn done" data-act="done" data-id="${escapeAttr(it.id)}">Mark Done ✓</button>
        <button class="btn" data-act="snooze" data-id="${escapeAttr(it.id)}">Snooze 4h</button>
      </div>`;
  }

  function openSaver() {
    saverOpen = true;
    document.getElementById("saver-overlay")?.classList.add("active");
    requestWakeLock();
    renderSaverCard();
  }

  function closeSaver() {
    saverOpen = false;
    document.getElementById("saver-overlay")?.classList.remove("active");
    resetIdle();
  }

  function resetIdle() {
    if (idleTimer) clearTimeout(idleTimer);
    if (!saverOpen) idleTimer = setTimeout(openSaver, IDLE_MS);
  }

  function escapeHtml(s) {
    return String(s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  }
  function escapeAttr(s) { return escapeHtml(s); }

  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-act]");
    if (btn) {
      ev.stopPropagation();
      const act = btn.getAttribute("data-act");
      const id = btn.getAttribute("data-id");
      mutateTask(act, { id });
      return;
    }
    if (ev.target.id === "btn-launch-saver") {
      ev.stopPropagation();
      openSaver();
      return;
    }
    if (ev.target.id === "btn-add-task") {
      ev.stopPropagation();
      const inp = document.getElementById("new-task-input");
      if (inp && inp.value.trim()) {
        mutateTask("add", { title: inp.value.trim() });
        inp.value = "";
      }
      return;
    }
    if (saverOpen && !ev.target.closest(".saver-surf-card")) {
      closeSaver();
    }
  });

  ["touchstart", "mousemove", "keydown"].forEach(evt => {
    window.addEventListener(evt, () => { if (!saverOpen) resetIdle(); }, { passive: true });
  });

  let drift = 0;
  setInterval(() => {
    const now = new Date();
    const clk = document.getElementById("saver-clock");
    if (clk) clk.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    surfIdx++;
    if (saverOpen) renderSaverCard();
  }, 12000);

  setInterval(() => {
    drift = (drift + 1) % 4;
    const el = document.getElementById("saver-drift");
    if (el) el.style.transform = `translate(${[0, 8, 0, -8][drift]}px, ${[0, 5, -5, 0][drift]}px)`;
  }, 60000);

  const clk = document.getElementById("saver-clock");
  if (clk) clk.textContent = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (location.search.includes("screensaver=1")) openSaver();
  else resetIdle();

  loadQueue();
  setInterval(loadQueue, 20000);
})();
