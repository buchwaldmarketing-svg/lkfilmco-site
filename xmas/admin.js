// Christmas Giveaway drawing. Reads a Formspree CSV export in the browser (nothing is uploaded),
// removes repeat emails, lets Lee take out anyone not eligible, then draws one entry at random.
(() => {
  const $ = (s) => document.querySelector(s);
  const CFG = JSON.parse($("#xmas-config").textContent);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  let rows = [];
  const out = $("#out");

  function parseCSV(text) {
    const res = [];
    let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); res.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); res.push(row); }
    const [head, ...body] = res.filter((r) => r.some((x) => x.trim()));
    const keys = head.map((h) => h.replace(/^﻿/, "").trim().toLowerCase());
    return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] || "").trim()])));
  }

  const normEmail = (e) => {
    let [l, d] = String(e || "").trim().toLowerCase().split("@");
    if (!d) return l;
    if (d === "googlemail.com") d = "gmail.com";
    l = l.split("+")[0];
    if (d === "gmail.com") l = l.replace(/\./g, "");
    return `${l}@${d}`;
  };
  const pick = (r, ...ks) => { for (const k of ks) if (r[k]) return r[k]; return ""; };
  const count = (arr, f) => { const m = new Map(); arr.forEach((x) => { const k = f(x) || "Not given"; m.set(k, (m.get(k) || 0) + 1); }); return [...m].sort((a, b) => b[1] - a[1]); };
  const brk = (list) => list.map(([k, n]) => `<div class="brk-row"><span>${esc(k)}</span><b>${n}</b></div>`).join("") || "<p>None</p>";

  $("#csv").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const all = parseCSV(await f.text());
    const entries = all.filter((r) => /giveaway entry/i.test(pick(r, "form")) || /^GIVEAWAY ENTRY/i.test(pick(r, "_subject", "subject")));
    if (!entries.length) { $("#csv-msg").textContent = "No giveaway entries found in that file. Make sure it's the Formspree export of the LK Film Co. form."; return; }
    const seen = new Set();
    rows = [];
    entries.forEach((r) => {
      const key = normEmail(r.email);
      const dup = seen.has(key);
      seen.add(key);
      const date = pick(r, "wedding_date");
      const inRange = date >= CFG.from && date <= CFG.to;
      rows.push({
        r, key, dup, date, inRange,
        name: `${pick(r, "first_name")} ${pick(r, "last_name")}`.trim(),
        out: dup || !inRange || !pick(r, "rules") || /^yes/i.test(pick(r, "has_videographer")),
        why: dup ? "Repeat email" : !inRange ? "Date outside the giveaway" : !pick(r, "rules") ? "Didn't agree to rules" : /^yes/i.test(pick(r, "has_videographer")) ? "Already has a videographer" : "",
      });
    });
    $("#csv-msg").textContent = "";
    render();
  });

  function render(result) {
    const pool = rows.filter((x) => !x.out);
    const unique = rows.filter((x) => !x.dup).length;
    // After the New Year's Eve extension closes, draw no matter how many entries there are.
    const minOk = pool.length >= CFG.min || Date.now() > new Date(CFG.backupClose).getTime();
    out.innerHTML = `
      <div class="stats" style="margin-top:22px">
        <div class="stat"><b>${rows.length}</b><span>Total entries</span></div>
        <div class="stat"><b>${unique}</b><span>Unique emails</span></div>
        <div class="stat"><b>${pool.length}</b><span>In the drawing</span></div>
        <div class="stat"><b>${rows.filter((x) => /yes/i.test(x.r.email_consent || "")).length} / ${rows.filter((x) => /yes/i.test(x.r.sms_consent || "")).length}</b><span>Email / text opt-ins</span></div>
      </div>
      <div class="cols">
        <div class="card"><h3>Source</h3>${brk(count(rows, (x) => x.r.utm_source || x.r.source))}</div>
        <div class="card"><h3>Budget</h3>${brk(count(rows, (x) => x.r.budget))}</div>
        <div class="card"><h3>Wedding month</h3>${brk(count(rows, (x) => (x.date || "").slice(0, 7)))}</div>
      </div>
      <div class="card" style="margin-top:16px">
        <h3>2. Take out anyone who isn't eligible</h3>
        <p class="count">Uncheck couples who already booked you, dates you're already booked, or weddings more than two hours from Dallas.</p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>In</th><th>Couple</th><th>Wedding</th><th>Venue</th><th>Already has a videographer</th><th>Note</th></tr></thead><tbody>
        ${rows.map((x, i) => `<tr><td><input type="checkbox" data-i="${i}" ${x.out ? "" : "checked"} ${x.dup ? "disabled" : ""} aria-label="Include ${esc(x.name)}"></td>
          <td><b>${esc(x.name)}</b><div class="sub">${esc(x.r.email)}${x.r.phone ? " · " + esc(x.r.phone) : ""}</div></td>
          <td>${esc(x.r.wedding_date_pretty || x.date)}</td><td>${esc(x.r.venue)}</td><td>${esc(x.r.has_videographer)}</td>
          <td>${x.why ? `<span class="tag bad">${esc(x.why)}</span>` : ""}</td></tr>`).join("")}
        </tbody></table></div>
      </div>
      <div class="card drawbox" style="margin-top:16px">
        <h3>3. Draw</h3>
        <p>${pool.length} couples in the drawing. Each has the same chance.${!minOk ? ` <span class="tag bad">Under ${CFG.min}. Keep entries open to Dec 30 and draw on New Year's Eve, whatever the count.</span>` : ""}</p>
        <p>Type <b>DRAW</b> to confirm. <input id="word" autocomplete="off" aria-label="Type DRAW"> <button class="sbtn red" id="go" ${!minOk || !pool.length ? "disabled" : ""}>Draw now</button></p>
        ${result || ""}
      </div>`;
  }

  out.addEventListener("change", (e) => {
    const i = e.target.dataset.i;
    if (i === undefined) return;
    rows[i].out = !e.target.checked;
    rows[i].why = rows[i].out ? rows[i].why || "Taken out by Lee" : "";
    render();
  });

  out.addEventListener("click", (e) => {
    if (e.target.id !== "go") return;
    if ($("#word").value.trim().toUpperCase() !== "DRAW") { alert("Type DRAW to confirm."); return; }
    const pool = rows.filter((x) => !x.out);
    // Unbiased random index: crypto randomness with rejection sampling.
    const max = Math.floor(0x100000000 / pool.length) * pool.length;
    const buf = new Uint32Array(1);
    do crypto.getRandomValues(buf); while (buf[0] >= max);
    const w = pool[buf[0] % pool.length];
    const at = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }) + " CT";
    const record = [`Christmas Giveaway drawing`, `Drawn: ${at}`, `Couples in the drawing: ${pool.length}`, `Winner: ${w.name} <${w.r.email}> ${w.r.phone || ""}`, `Wedding: ${w.r.wedding_date_pretty || w.date} · ${w.r.venue}`, ``, `Taken out:`, ...rows.filter((x) => x.out).map((x) => `- ${x.name} <${x.r.email}>: ${x.why}`), ``, `In the drawing:`, ...pool.map((x) => `- ${x.name} <${x.r.email}>`)].join("\n");
    const url = URL.createObjectURL(new Blob([record], { type: "text/plain" }));
    render(`<div class="winner"><p class="k">Winner · drawn from ${pool.length}</p><h3>${esc(w.name)}</h3>
      <p>${esc(w.r.email)}${w.r.phone ? " · " + esc(w.r.phone) : ""}<br>${esc(w.r.wedding_date_pretty || w.date)} · ${esc(w.r.venue)}</p>
      <p class="count">Nobody has been contacted. <a href="${url}" download="christmas-drawing-record.txt">Download the drawing record</a> and keep it.</p></div>`);
  });
})();
