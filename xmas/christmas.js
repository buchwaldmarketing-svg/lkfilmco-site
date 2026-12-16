// The Christmas Giveaway: clear nav over the hero, hero video, reveal, entry pop-up.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- analytics: events only, never names, emails, phones, dates or venues ----
  const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  const track = (name, params = {}) => { if (!optedOut) try { window.gtag && gtag("event", name, { campaign: "christmas_giveaway", ...params }); } catch {} };
  const pixel = (kind, name, params = {}) => { if (!optedOut) try { window.fbq && fbq(kind, name, { content_name: "Christmas Giveaway", ...params }); } catch {} };

  // ---- first-touch source + UTM, kept for this visit only ----
  let src = null;
  try { src = JSON.parse(sessionStorage.getItem("xmas_src") || "null"); } catch {}
  if (!src) {
    const q = new URLSearchParams(location.search);
    const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : "";
    const host = ref ? new URL(ref).hostname.replace(/^www\./, "") : "";
    const u = (k) => (q.get(k) || "").slice(0, 100) || null;
    const guess = (u("utm_source") || host || "direct").toLowerCase();
    const source = /instagram|^ig$/.test(guess) ? "instagram" : /tiktok/.test(guess) ? "tiktok" : /facebook|fb\.|^fb$|meta/.test(guess) ? "facebook" : /google/.test(guess) ? "google" : guess === "direct" ? "direct" : guess.slice(0, 60);
    src = {
      source,
      referrer: ref ? `${new URL(ref).origin}${new URL(ref).pathname}`.slice(0, 200) : null,
      landing_path: location.pathname,
      utm_source: u("utm_source"), utm_medium: u("utm_medium"), utm_campaign: u("utm_campaign"), utm_term: u("utm_term"), utm_content: u("utm_content"),
    };
    try { sessionStorage.setItem("xmas_src", JSON.stringify(src)); } catch {}
  }
  track("xmas_page_view", { traffic_source: src.source });

  // ---- clear nav while over the hero ----
  const nav = $("nav");
  const hero = $(".xm-hero");
  if (nav && hero) {
    const tick = () => nav.classList.toggle("n-clear", window.scrollY < hero.offsetHeight - 70);
    tick();
    addEventListener("scroll", tick, { passive: true });
  }

  // ---- hero video: tall on phones, wide on desktop; poster only for reduced motion / data saver ----
  const v = $(".xm-hero video");
  if (v) {
    const wide = matchMedia("(min-width: 900px) and (min-aspect-ratio: 1/1)").matches;
    v.poster = wide ? v.dataset.posterWide : v.dataset.posterTall;
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!reduced && !saveData) {
      v.src = wide ? v.dataset.wide : v.dataset.tall;
      v.muted = true;
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  // ---- reveal ----
  const io = "IntersectionObserver" in window && !reduced
    ? new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add("on"); io.unobserve(x.target); } }), { rootMargin: "0px 0px -8% 0px" })
    : null;
  document.querySelectorAll(".sx-in").forEach((el) => (io ? io.observe(el) : el.classList.add("on")));

  // ---- latest films: open the VidFlow player in the site's film pop-up ----
  const fm = $("#film-modal");
  const ff = $("#film-frame");
  if (fm && ff) {
    const closeFilm = () => { fm.classList.remove("open"); ff.src = ""; document.documentElement.style.overflow = ""; };
    document.querySelectorAll(".xm-film").forEach((b) => b.addEventListener("click", () => {
      ff.src = "https://galleries.vidflow.co/videos/" + b.dataset.vid;
      fm.classList.add("open");
      document.documentElement.style.overflow = "hidden";
      track("xmas_film_play", { film: b.dataset.vid });
    }));
    $("#film-close").addEventListener("click", closeFilm);
    fm.addEventListener("click", (e) => { if (e.target === fm) closeFilm(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && fm.classList.contains("open")) closeFilm(); });
    // The caption button under the film (added by site.js) enters the giveaway here instead of going to /contact.
    const book = fm.querySelector(".modal-book");
    if (book) {
      book.textContent = "Enter the giveaway";
      book.setAttribute("href", "#enter");
      book.addEventListener("click", (e) => { e.preventDefault(); closeFilm(); setTimeout(() => open(), 50); });
    }
  }

  // ---- pop-up ----
  const dlg = $("#xm-dlg");
  const form = $("#entry");
  const msg = $("#form-msg");
  let opened = 0;

  function open(e) {
    if (e) e.preventDefault();
    if (!dlg.open) dlg.showModal();
    if (!opened) { opened = Date.now(); track("xmas_form_start"); }
    setTimeout(() => $("#first_name").focus({ preventScroll: true }), 60);
  }
  document.querySelectorAll("[data-enter]").forEach((b) => b.addEventListener("click", open));
  dlg.querySelector("[data-close]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); }); // tap outside closes
  if (location.hash === "#enter") open();

  const showErr = (name, text) => {
    const box = form.querySelector(`[data-err="${name}"]`);
    if (!box) return;
    box.textContent = text || "";
    const fld = box.closest(".xm-fld");
    if (fld) fld.classList.toggle("bad", !!text);
  };
  form.addEventListener("input", (ev) => { const n = ev.target.name; if (n) showErr(n === "sms_consent" ? "phone" : n, ""); });
  // Answering yes to "booked a videographer" explains right away that they can't enter.
  form.querySelectorAll('input[name="has_videographer"]').forEach((r) => r.addEventListener("change", () => {
    if (r.checked && r.value === "yes") showErr("has_videographer", "This giveaway is for couples who haven't booked a videographer yet, so you can't enter. Congrats on finding yours.");
  }));

  const CFG = JSON.parse($("#xmas-config").textContent);
  const pretty = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    const fd = new FormData(form);
    const val = (k) => String(fd.get(k) || "").trim();
    const data = {
      first_name: val("first_name"), last_name: val("last_name"), email: val("email"), phone: val("phone"),
      wedding_date: val("wedding_date"), venue: val("venue"), has_videographer: val("has_videographer"),
      rules: !!fd.get("rules"), sms_consent: !!fd.get("sms_consent"),
    };
    const errs = {};
    if (!data.first_name) errs.first_name = "Add your first name.";
    if (!data.last_name) errs.last_name = "Add your last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errs.email = "Check your email.";
    if (!data.wedding_date) errs.wedding_date = "Add your wedding date.";
    if (!data.venue) errs.venue = "Add your venue or city.";
    if (!data.has_videographer) errs.has_videographer = "Pick yes or no.";
    else if (data.has_videographer === "yes") errs.has_videographer = "This giveaway is for couples who haven't booked a videographer yet, so you can't enter. Congrats on finding yours.";
    if (!data.rules) errs.rules = "Please agree to the official rules.";
    if (data.phone && data.phone.replace(/\D/g, "").length < 10) { errs.phone = "Check your phone number."; $(".xm-more").open = true; }
    if (data.sms_consent && !data.phone) { errs.phone = "Add your phone for texts."; $(".xm-more").open = true; }
    form.querySelectorAll("[data-err]").forEach((b) => showErr(b.dataset.err, ""));
    if (Object.keys(errs).length) {
      Object.entries(errs).forEach(([k, t]) => showErr(k, t));
      const first = form.querySelector(".bad input, .bad select") || form.querySelector(`[name="${Object.keys(errs)[0]}"]`);
      first && first.focus();
      return;
    }

    // One entry per email on this device. Lee removes any repeats when he draws.
    const key = data.email.toLowerCase();
    try {
      const prev = JSON.parse(localStorage.getItem("xmas_done") || "null");
      if (prev && prev.email === key) {
        sessionStorage.setItem("xmas_entered", JSON.stringify({ ok: true, duplicate: true }));
        location.href = "/christmas/entered";
        return;
      }
    } catch {}

    const date = pretty(data.wedding_date);
    $("#xm-date-pretty").value = date;
    $("#xm-source").value = src.source || "";
    ["utm_source", "utm_medium", "utm_campaign"].forEach((k) => { $("#xm-" + k).value = src[k] || ""; });
    $("#xm-entered-at").value = new Date().toLocaleString("en-US", { timeZone: "America/Chicago" }) + " CT";
    $("#xm-subject").value = `GIVEAWAY ENTRY: ${data.first_name} ${data.last_name} · ${date} · ${data.venue}${data.phone ? " · " + data.phone : ""}`;

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Sending";
    try {
      const r = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error();
      track("xmas_entry", { traffic_source: src.source });
      track("generate_lead", { method: "christmas_giveaway" });
      pixel("track", "Lead", { content_category: "giveaway_entry" });
      const eligible = data.wedding_date >= CFG.from && data.wedding_date <= CFG.to;
      const out = {
        ok: true, first_name: data.first_name, eligible, has_phone: !!data.phone,
        offer_open: Date.now() <= new Date(CFG.offerEnds).getTime(),
        // kept in this browser tab only, so the offer request needs no second form
        lead: { name: `${data.first_name} ${data.last_name}`, email: data.email, phone: data.phone, date, venue: data.venue },
      };
      try { sessionStorage.setItem("xmas_entered", JSON.stringify(out)); localStorage.setItem("xmas_done", JSON.stringify({ email: key })); } catch {}
      location.href = "/christmas/entered";
      return;
    } catch {
      msg.innerHTML = 'That didn\'t go through. Try again, or text me at <a href="sms:+12145774801">214-577-4801</a>.';
    }
    btn.disabled = false;
    btn.textContent = "Enter the giveaway";
  });
})();
