// Christmas Giveaway admin. All data comes from /api/admin/christmas behind the passcode cookie.
(() => {
  const API = "/api/admin/christmas";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => "$" + Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
  const fmtDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }); };
  const fmtTime = (iso) => iso ? new Date(iso).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + " CT" : "";
  const STATUS = { new: "New", qualified: "Qualified", contacted: "Contacted", offer_requested: "Wants the offer", booked: "Booked", not_a_fit: "Not a fit" };
  const QUALIFIED = ["qualified", "contacted", "offer_requested", "booked"];

  let D = null;
  let tab = "overview";
  let drawState = null;
  const f = { q: "", status: "", budget: "", source: "", consent: "", eligible: "" };

  async function api(action, opts = {}) {
    const r = await fetch(`${API}?action=${action}`, {
      method: opts.body ? "POST" : "GET",
      headers: opts.body ? { "content-type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
    });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && action !== "login") { showLogin(); throw new Error("auth"); }
    return { ok: r.ok, status: r.status, data };
  }

  function showLogin() { $("#login").hidden = false; $("#dash").hidden = true; }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#login-msg").textContent = "";
    const r = await api("login", { body: { passcode: $("#pass").value } });
    if (r.ok) { $("#pass").value = ""; load(); } else $("#login-msg").textContent = r.data.message || "Couldn't sign in.";
  });

  async function load() {
    const r = await api("data").catch(() => null);
    if (!r) return;
    if (!r.ok) { $("#login").hidden = true; $("#dash").hidden = false; $("#dash").innerHTML = `<div class="wrap"><p class="msg">${esc(r.data.message || "Couldn't load entries.")}</p></div>`; return; }
    D = r.data;
    $("#login").hidden = true;
    $("#dash").hidden = false;
    render();
  }

  const counts = (arr, key) => {
    const m = new Map();
    arr.forEach((x) => { const k = key(x) || "Not given"; m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const brk = (rows, total) => `<div class="brk">${rows.map(([k, n]) => `<span>${esc(k)}</span><b>${n}</b><i style="--w:${total ? Math.round((n / total) * 100) : 0}%"></i>`).join("") || "<span>None yet</span>"}</div>`;

  function stats() {
    const E = D.entries;
    const dupes = D.audit.filter((a) => a.action === "duplicate_attempt").length;
    const booked = E.filter((e) => e.status === "booked");
    return [
      ["Total submissions", E.length + dupes],
      ["Unique entries", E.length],
      ["Eligible for drawing", D.draw.eligible],
      ["Qualified inquiries", E.filter((e) => QUALIFIED.includes(e.status)).length],
      ["Saw the offer", E.filter((e) => e.offer_viewed_at).length],
      ["Asked for the offer", E.filter((e) => e.offer_requested_at).length],
      ["Booked", booked.length],
      ["Booked with offer", booked.filter((e) => e.booked_with_offer).length],
      ["Contract revenue", money(booked.reduce((s, e) => s + Number(e.contract_value || 0), 0))],
      ["Email opt-ins", E.filter((e) => e.email_consent).length],
      ["Text opt-ins", E.filter((e) => e.sms_consent).length],
      ["Already have a videographer", E.filter((e) => e.has_videographer === "yes").length],
    ].map(([k, v]) => `<div class="stat"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join("");
  }

  function overview() {
    const E = D.entries;
    const n = E.length;
    const month = (e) => { const [y, m] = e.wedding_date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", year: "numeric" }); };
    const byMonth = counts(E, month).sort((a, b) => new Date(a[0]) - new Date(b[0]));
    return `<div class="stats">${stats()}</div>
    <div class="cols">
      <div class="card"><h3>Traffic source</h3>${brk(counts(E, (e) => e.utm_source || e.source), n)}</div>
      <div class="card"><h3>Budget</h3>${brk(counts(E, (e) => e.budget), n)}<p class="count" style="margin-top:10px">Budget never affects the drawing.</p></div>
      <div class="card"><h3>Wedding dates by month</h3>${brk(byMonth, n)}</div>
      <div class="card"><h3>Venues and cities</h3>${brk(counts(E, (e) => (e.venue || "").trim().toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())).slice(0, 12), n)}</div>
      <div class="card"><h3>Lead status</h3>${brk(counts(E, (e) => STATUS[e.status]), n)}</div>
      <div class="card"><h3>Marketing consent</h3>${brk([["Email yes", E.filter((e) => e.email_consent).length], ["Text yes", E.filter((e) => e.sms_consent).length], ["Neither", E.filter((e) => !e.email_consent && !e.sms_consent).length]], n)}</div>
    </div>`;
  }

  function filtered() {
    const q = f.q.trim().toLowerCase();
    return D.entries.filter((e) => {
      if (q && ![e.first_name, e.last_name, e.partner_name, e.email, e.phone, e.venue, e.instagram, e.notes].join(" ").toLowerCase().includes(q)) return false;
      if (f.status && e.status !== f.status) return false;
      if (f.budget && (e.budget || "Not given") !== f.budget) return false;
      if (f.source && (e.utm_source || e.source || "Not given") !== f.source) return false;
      if (f.consent === "email" && !e.email_consent) return false;
      if (f.consent === "sms" && !e.sms_consent) return false;
      if (f.consent === "none" && (e.email_consent || e.sms_consent)) return false;
      if (f.eligible === "yes" && !e.eligible) return false;
      if (f.eligible === "no" && e.eligible) return false;
      return true;
    });
  }

  function opts(list, cur, all) { return `<option value="">${all}</option>` + list.map((v) => `<option ${v === cur ? "selected" : ""} value="${esc(v)}">${esc(v)}</option>`).join(""); }

  function entriesTab() {
    const sources = [...new Set(D.entries.map((e) => e.utm_source || e.source || "Not given"))];
    const budgets = [...new Set(D.entries.map((e) => e.budget || "Not given"))];
    const booked = new Map(D.dates.map((d) => [d.date, d.status]));
    const rows = filtered();
    return `<div class="filters">
      <input id="fq" type="search" placeholder="Search name, email, phone, venue" value="${esc(f.q)}">
      <select id="fstatus"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${f.status === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <select id="fbudget">${opts(budgets, f.budget, "All budgets")}</select>
      <select id="fsource">${opts(sources, f.source, "All sources")}</select>
      <select id="fconsent"><option value="">Any consent</option><option value="email" ${f.consent === "email" ? "selected" : ""}>Email yes</option><option value="sms" ${f.consent === "sms" ? "selected" : ""}>Text yes</option><option value="none" ${f.consent === "none" ? "selected" : ""}>Neither</option></select>
      <select id="feligible"><option value="">Eligible or not</option><option value="yes" ${f.eligible === "yes" ? "selected" : ""}>Eligible</option><option value="no" ${f.eligible === "no" ? "selected" : ""}>Not eligible</option></select>
    </div>
    <p class="count">${rows.length} of ${D.entries.length}</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Couple</th><th>Wedding</th><th>Budget</th><th>Source</th><th>Consent</th><th>Status</th><th>Entered</th></tr></thead><tbody>
    ${rows.map((e) => `<tr class="row" data-id="${e.id}">
      <td><b>${esc(e.first_name)} ${esc(e.last_name)}</b>${e.partner_name ? ` + ${esc(e.partner_name)}` : ""}<div class="sub">${esc(e.email)}${e.phone ? " · " + esc(e.phone) : ""}</div>${e.winner_rank ? ` <span class="tag good">${e.winner_rank === 1 ? "Winner" : "Alternate " + (e.winner_rank - 1)}</span>` : ""}${e.is_test ? ' <span class="tag">Test</span>' : ""}</td>
      <td>${fmtDate(e.wedding_date)}${booked.get(e.wedding_date) ? ` <span class="tag bad">Date ${booked.get(e.wedding_date)}</span>` : ""}${!e.eligible ? ' <span class="tag bad">Not eligible</span>' : ""}<div class="sub">${esc(e.venue)}</div></td>
      <td>${esc(e.budget || "")}</td>
      <td>${esc(e.utm_source || e.source || "")}<div class="sub">${esc(e.utm_campaign || "")}</div></td>
      <td>${e.email_consent ? "Email " : ""}${e.sms_consent ? "Text" : ""}${!e.email_consent && !e.sms_consent ? '<span class="sub">None</span>' : ""}</td>
      <td><select data-status="${e.id}" aria-label="Status for ${esc(e.first_name)}">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></td>
      <td class="sub">${fmtTime(e.created_at)}</td></tr>`).join("") || '<tr><td colspan="7">No entries match.</td></tr>'}
    </tbody></table></div>`;
  }

  function datesTab() {
    const onDate = (d) => D.entries.filter((e) => e.wedding_date === d).length;
    return `<p class="count">Mark dates you can't film. Entries on those dates are flagged, and couples entering with a booked date don't see the booking offer.</p>
    <form class="dates-add" id="date-form"><input type="date" id="d-date" required><select id="d-status"><option value="booked">Booked</option><option value="held">Held</option></select><input id="d-note" placeholder="Note (optional)" maxlength="200"><button class="sbtn dark" type="submit">Save date</button></form>
    <div class="tbl-wrap"><table class="tbl" style="min-width:0"><thead><tr><th>Date</th><th>Status</th><th>Note</th><th>Entries on this date</th><th></th></tr></thead><tbody>
    ${D.dates.map((d) => `<tr><td>${fmtDate(d.date)}</td><td>${esc(d.status)}</td><td>${esc(d.note || "")}</td><td>${onDate(d.date)}</td><td><button class="sbtn" data-undate="${d.date}">Open it back up</button></td></tr>`).join("") || '<tr><td colspan="5">No dates marked yet.</td></tr>'}
    </tbody></table></div>`;
  }

  function drawTab() {
    const drawn = D.entries.filter((e) => e.winner_rank).sort((a, b) => a.winner_rank - b.winner_rank);
    return `<div class="drawbox">
      <p>The drawing picks one entry at random from every entry marked eligible that came in before entries closed. Each eligible entry has the same odds. Budget, consent and bookings play no part. Nothing is published and nobody is contacted automatically.</p>
      ${drawn.length ? `<div class="card" style="margin-bottom:16px"><h3>Already drawn</h3>${drawn.map((e) => `<p>${e.winner_rank === 1 ? "Winner" : "Alternate " + (e.winner_rank - 1)}: <b>${esc(e.first_name)} ${esc(e.last_name)}</b> · ${fmtDate(e.wedding_date)}</p>`).join("")}</div>` : ""}
      ${!drawState ? `<button class="sbtn dark" id="draw-prep">${drawn.length ? "Draw an alternate" : "Prepare the drawing"}</button>` : `
        <div class="card"><p><b>${drawState.eligible}</b> eligible entries in the pool.${drawState.eligible < drawState.min && !D.entries.some((e) => e.winner_rank) ? ` <span class="tag bad">Needs ${drawState.min} to draw</span>` : ""}</p>
        <p>Check the Entries tab first: mark anyone who isn't eligible (booked date, outside the area) before you draw.</p>
        <p>Type <b>DRAW</b> to confirm.</p>
        <input id="draw-word" autocomplete="off" aria-label="Type DRAW to confirm"> <button class="sbtn red" id="draw-go">Draw now</button> <button class="sbtn" id="draw-cancel">Cancel</button>
        <p class="msg" id="draw-msg"></p></div>`}
      <div id="draw-out"></div>
    </div>`;
  }

  function auditTab() {
    return `<div class="audit"><ul>${D.audit.map((a) => `<li><b>${esc(a.action.replace(/_/g, " "))}</b> · ${fmtTime(a.at)}${a.detail ? ` <span class="sub">${esc(JSON.stringify(a.detail))}</span>` : ""}</li>`).join("") || "<li>Nothing yet.</li>"}</ul></div>`;
  }

  function render() {
    const T = { overview: "Overview", entries: "Entries", dates: "Date availability", draw: "Winner drawing", audit: "Audit log" };
    const body = { overview, entries: entriesTab, dates: datesTab, draw: drawTab, audit: auditTab }[tab]();
    $("#dash").innerHTML = `<div class="wrap">
      <div class="bar"><div><p class="k">LK Film Co.</p><h1>Christmas Giveaway <span class="pill ${D.status === "live" ? "" : "warn"}">${D.status === "live" ? "Live" : "Preview"}</span></h1></div>
      <div class="actions"><a class="sbtn" href="${API}?action=export">Export CSV</a><button class="sbtn" id="refresh">Refresh</button><button class="sbtn" id="logout">Sign out</button></div></div>
      <nav class="tabs" role="tablist">${Object.entries(T).map(([k, v]) => `<button role="tab" aria-selected="${tab === k}" data-tab="${k}">${v}</button>`).join("")}</nav>
      ${body}</div>
      <dialog class="drawer" id="drawer"></dialog>`;
  }

  function openEntry(id) {
    const e = D.entries.find((x) => x.id === id);
    if (!e) return;
    const dlg = $("#drawer");
    const kv = [
      ["Email", e.email], ["Phone", e.phone], ["Partner", e.partner_name], ["Wedding", fmtDate(e.wedding_date)], ["Venue or city", e.venue],
      ["Has a videographer", e.has_videographer], ["Budget", e.budget], ["Instagram", e.instagram ? "@" + e.instagram : ""], ["Story", e.story],
      ["Email consent", e.email_consent ? `Yes · ${fmtTime(e.email_consent_at)}` : "No"], ["Text consent", e.sms_consent ? `Yes · ${fmtTime(e.sms_consent_at)}` : "No"],
      ["Rules accepted", fmtTime(e.rules_accepted_at)], ["Source", [e.utm_source || e.source, e.utm_medium, e.utm_campaign].filter(Boolean).join(" / ")],
      ["Referrer", e.referrer], ["Offer seen", fmtTime(e.offer_viewed_at)], ["Offer requested", fmtTime(e.offer_requested_at)],
      ["Confirmation email", e.confirmation_sent ? "Sent" : "Not sent"], ["Entered", fmtTime(e.created_at)],
    ].filter(([, v]) => v);
    dlg.innerHTML = `<div class="dr"><p class="k">Entry</p><h2>${esc(e.first_name)} ${esc(e.last_name)}</h2>
      <dl class="kv">${kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <form class="ed" id="ed">
        <label>Status<select name="status">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${e.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="row2"><input type="checkbox" name="eligible" ${e.eligible ? "checked" : ""}> Eligible for the drawing</label>
        <label>Reason if not eligible<input name="ineligible_reason" value="${esc(e.ineligible_reason || "")}" maxlength="200"></label>
        <label class="row2"><input type="checkbox" name="booked_with_offer" ${e.booked_with_offer ? "checked" : ""}> Booked with the Christmas offer</label>
        <label>Contract value ($)<input name="contract_value" inputmode="decimal" value="${e.contract_value ?? ""}"></label>
        <label>Notes<textarea name="notes" maxlength="2000">${esc(e.notes || "")}</textarea></label>
        <div class="actions"><button class="sbtn dark" type="submit">Save</button><button class="sbtn" type="button" id="ed-close">Close</button></div>
        <p class="msg" id="ed-msg"></p>
      </form></div>`;
    dlg.showModal();
    $("#ed-close").onclick = () => dlg.close();
    $("#ed").onsubmit = async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const r = await api("update", { body: {
        id, status: fd.get("status"), eligible: fd.get("eligible") === "on", ineligible_reason: fd.get("ineligible_reason"),
        booked_with_offer: fd.get("booked_with_offer") === "on", contract_value: fd.get("contract_value"), notes: fd.get("notes"),
      } });
      if (r.ok) { dlg.close(); await load(); } else $("#ed-msg").textContent = r.data.message || "Couldn't save.";
    };
  }

  document.addEventListener("click", async (ev) => {
    const t = ev.target;
    if (t.matches("[data-tab]")) { tab = t.dataset.tab; drawState = null; render(); return; }
    if (t.id === "refresh") return load();
    if (t.id === "logout") { await api("logout", { body: {} }); D = null; return showLogin(); }
    if (t.matches("[data-undate]")) { await api("date", { body: { date: t.dataset.undate, status: null } }); return load(); }
    if (t.id === "draw-prep") { const r = await api("draw_preview", { body: {} }); if (r.ok) { drawState = r.data; render(); } return; }
    if (t.id === "draw-cancel") { drawState = null; return render(); }
    if (t.id === "draw-go") {
      const r = await api("draw_confirm", { body: { confirm: $("#draw-word").value.trim().toUpperCase(), pool_hash: drawState.pool_hash } });
      if (!r.ok) { $("#draw-msg").textContent = r.data.message || "Couldn't draw."; return; }
      const w = r.data.winner;
      drawState = null;
      await load();
      tab = "draw"; render();
      $("#draw-out").innerHTML = `<div class="winner"><p class="k">${r.data.rank === 1 ? "Winner" : "Alternate"} · drawn from ${r.data.pool_size} eligible entries</p>
        <h3>${esc(w.first_name)} ${esc(w.last_name)}</h3><p>${esc(w.email)}${w.phone ? " · " + esc(w.phone) : ""}<br>${fmtDate(w.wedding_date)} · ${esc(w.venue)}</p>
        <p class="count">Recorded in the audit log. Nobody has been contacted. Reach out yourself when you're ready.</p></div>`;
      return;
    }
    const row = t.closest && t.closest("tr.row");
    if (row && !t.matches("select, option")) openEntry(row.dataset.id);
  });

  document.addEventListener("change", async (ev) => {
    const t = ev.target;
    if (t.matches("[data-status]")) {
      const r = await api("update", { body: { id: t.dataset.status, status: t.value } });
      if (r.ok) { const e = D.entries.find((x) => x.id === t.dataset.status); Object.assign(e, r.data.entry); }
      return;
    }
    const map = { fstatus: "status", fbudget: "budget", fsource: "source", fconsent: "consent", feligible: "eligible" };
    if (map[t.id]) { f[map[t.id]] = t.value; render(); }
  });

  document.addEventListener("input", (ev) => {
    if (ev.target.id === "fq") {
      f.q = ev.target.value;
      const pos = ev.target.selectionStart;
      render();
      const q = $("#fq"); q.focus(); q.setSelectionRange(pos, pos);
    }
  });

  document.addEventListener("submit", async (ev) => {
    if (ev.target.id !== "date-form") return;
    ev.preventDefault();
    await api("date", { body: { date: $("#d-date").value, status: $("#d-status").value, note: $("#d-note").value } });
    load();
  });

  load();
})();
