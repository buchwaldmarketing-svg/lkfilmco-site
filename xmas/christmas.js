// The Christmas Giveaway: hero video, entry form, confirmation and offer.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const CFG = JSON.parse($("#xmas-config").textContent);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- analytics: events only, never names, emails, phones, dates or venues ----
  const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  function track(name, params = {}) {
    if (optedOut) return;
    try { window.gtag && gtag("event", name, { campaign: "christmas_giveaway", ...params }); } catch {}
  }
  function pixel(kind, name, params = {}) {
    if (optedOut) return;
    try { window.fbq && fbq(kind, name, { content_name: "Christmas Giveaway", ...params }); } catch {}
  }

  // ---- first-touch source + UTM (stored for this visit only) ----
  const KEY = "xmas_src";
  let src = null;
  try { src = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch {}
  if (!src) {
    const q = new URLSearchParams(location.search);
    const ref = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer : "";
    const host = ref ? new URL(ref).hostname.replace(/^www\./, "") : "";
    const u = (k) => (q.get(k) || "").slice(0, 100) || null;
    const guess = (u("utm_source") || host || "direct").toLowerCase();
    const source =
      /instagram|^ig$/.test(guess) ? "instagram" :
      /tiktok/.test(guess) ? "tiktok" :
      /facebook|fb\.|^fb$|meta/.test(guess) ? "facebook" :
      /google/.test(guess) ? "google" :
      guess === "direct" ? "direct" : guess.slice(0, 60);
    src = {
      source,
      referrer: ref ? `${new URL(ref).origin}${new URL(ref).pathname}`.slice(0, 200) : null,
      landing_path: location.pathname,
      utm_source: u("utm_source"), utm_medium: u("utm_medium"), utm_campaign: u("utm_campaign"),
      utm_term: u("utm_term"), utm_content: u("utm_content"),
    };
    try { sessionStorage.setItem(KEY, JSON.stringify(src)); } catch {}
  }
  track("xmas_page_view", { traffic_source: src.source });

  // ---- hero video: tall on phones, wide on desktop; poster only for reduced motion / data saver ----
  const v = $(".hero video");
  if (v) {
    const saveData = navigator.connection && navigator.connection.saveData;
    const wide = matchMedia("(min-aspect-ratio: 1/1) and (min-width: 760px)").matches;
    v.poster = wide ? v.dataset.posterWide : v.dataset.posterTall;
    if (!reduced && !saveData) {
      v.src = wide ? v.dataset.wide : v.dataset.tall;
      v.muted = true;
      const p = v.play();
      if (p && p.catch) p.catch(() => {});
    }
  }

  // ---- reveal on scroll ----
  const io = "IntersectionObserver" in window && !reduced
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("on"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" })
    : null;
  document.querySelectorAll(".rv").forEach((el) => (io ? io.observe(el) : el.classList.add("on")));

  // ---- form ----
  const form = $("#entry");
  const section = $("#enter");
  const done = $("#entered");
  const msg = $("#form-msg");
  const t0 = Date.now();
  let started = false;

  form.addEventListener("focusin", () => {
    if (started) return;
    started = true;
    track("xmas_form_start");
  });

  form.addEventListener("input", (ev) => {
    const name = ev.target.name;
    if (name) showErr(name === "sms_consent" ? "phone" : name, "");
  });

  const showErr = (name, text) => {
    const box = form.querySelector(`[data-err="${name}"]`);
    if (box) box.textContent = text || "";
    const fld = box && box.closest(".fld");
    if (fld) fld.classList.toggle("bad", !!text);
  };

  function check(data) {
    const errs = {};
    if (!data.first_name) errs.first_name = "Add your first name.";
    if (!data.last_name) errs.last_name = "Add your last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.email)) errs.email = "Check your email address.";
    if (!data.wedding_date) errs.wedding_date = "Add your wedding date.";
    if (!data.venue) errs.venue = "Add your venue or city.";
    if (!data.has_videographer) errs.has_videographer = "Pick yes or no.";
    if (!data.rules) errs.rules = "Please confirm you read the official rules.";
    if (data.sms_consent && !data.phone) errs.phone = "Add a phone number for text messages, or leave texts unchecked.";
    return errs;
  }

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    const fd = new FormData(form);
    const val = (k) => String(fd.get(k) || "").trim();
    const data = {
      first_name: val("first_name"), last_name: val("last_name"), email: val("email"),
      wedding_date: val("wedding_date"), venue: val("venue"), has_videographer: val("has_videographer"),
      partner_name: val("partner_name"), phone: val("phone"), budget: val("budget"),
      instagram: val("instagram"), story: val("story"),
      rules: fd.get("rules") === "on", email_consent: fd.get("email_consent") === "on", sms_consent: fd.get("sms_consent") === "on",
      website: val("website"), elapsed_ms: Date.now() - t0, tracking: src,
    };
    form.querySelectorAll("[data-err]").forEach((b) => showErr(b.dataset.err, ""));
    const errs = check(data);
    if (Object.keys(errs).length) {
      Object.entries(errs).forEach(([k, t]) => showErr(k, t));
      const first = form.querySelector(".bad input, .bad select, .bad textarea, [data-err]:not(:empty)");
      const target = first && (first.matches("input,select,textarea") ? first : first.closest(".fld, fieldset, .chk")?.querySelector("input"));
      target && target.focus();
      return;
    }

    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    btn.textContent = "Sending";
    try {
      const r = await fetch("/api/christmas/enter", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
        credentials: "same-origin",
      });
      const out = await r.json().catch(() => ({}));
      if (r.ok && out.ok) {
        track("xmas_entry", { traffic_source: src.source });
        pixel("track", "Lead", { content_category: "giveaway_entry" });
        try { sessionStorage.setItem("xmas_entered", JSON.stringify(out)); } catch {}
        return showDone(out);
      }
      if (r.status === 409) {
        showDone({ duplicate: true, message: out.message });
        return;
      }
      if (r.status === 422 && out.errors) {
        Object.entries(out.errors).forEach(([k, t]) => showErr(k, t));
        msg.textContent = "A couple of things need a second look.";
      } else {
        msg.textContent = out.message || "Something went wrong. Please try again.";
      }
    } catch {
      msg.textContent = "You look offline. Check your connection and try again.";
    }
    btn.disabled = false;
    btn.textContent = "Enter the giveaway";
  });

  // ---- confirmation + offer ----
  function showDone(out, quiet) {
    section.hidden = true;
    done.hidden = false;
    const h = $("#entered-h");
    if (out.duplicate) {
      h.textContent = "You're already entered.";
      $("#entered-body").textContent = out.message || "One entry per couple, and yours is in.";
      $("#entered-note").hidden = true;
    } else if (out.first_name) {
      $("#entered-name").textContent = `${out.first_name}, `;
      if (!out.emailed) $("#entered-note").hidden = true;
    }
    if (!quiet) {
      done.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      h.focus({ preventScroll: true });
    }
    if (out.duplicate || !out.token) return;

    if (!out.eligible) {
      $("#entered-date").hidden = false;
      $("#entered-date").textContent = `Your wedding date falls outside the dates this giveaway covers (${CFG.datesLabel}). Your entry is saved, and I'll reach out if anything changes.`;
    }
    if (out.date_status === "booked") {
      $("#entered-date").hidden = false;
      $("#entered-date").textContent = "Heads up: your wedding date is already booked on my calendar. Your entry still counts. See the FAQ below for what that means.";
      return; // no booking offer for a date I can't film
    }
    if (!out.offer_open) return;

    const offer = $("#offer");
    offer.hidden = false;
    const seen = () => {
      track("xmas_offer_view");
      fetch("/api/christmas/offer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: out.token, action: "view" }) }).catch(() => {});
    };
    if ("IntersectionObserver" in window) {
      const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); seen(); } }, { threshold: 0.35 });
      o.observe(offer);
    } else seen();

    $("#offer-explore").addEventListener("click", (e) => {
      const more = $("#offer-more");
      more.hidden = false;
      e.currentTarget.setAttribute("aria-expanded", "true");
      e.currentTarget.hidden = true;
      track("xmas_offer_click");
      more.querySelector("h3").focus({ preventScroll: true });
      more.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }, { once: true });

    $("#offer-request").addEventListener("click", async (e) => {
      const b = e.currentTarget;
      const okMsg = $("#offer-ok");
      b.disabled = true;
      b.textContent = "Sending";
      try {
        const r = await fetch("/api/christmas/offer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: out.token, action: "request" }) });
        const o = await r.json().catch(() => ({}));
        if (r.ok) {
          b.hidden = true;
          okMsg.textContent = `Done. I have your details from your entry, so there's nothing else to fill out. I'll ${out.has_phone ? "text" : "email"} you within a day to check your date. Nothing is charged and nothing is signed until you say yes.`;
          track("xmas_offer_request");
          track("generate_lead", { method: "christmas_offer" });
          pixel("track", "Contact", { content_category: "christmas_offer" });
        } else {
          okMsg.textContent = o.message || "That didn't go through. Text me instead and I'll take care of it.";
          b.disabled = false;
          b.textContent = "Request my invitation";
        }
      } catch {
        okMsg.textContent = "You look offline. Try again in a moment.";
        b.disabled = false;
        b.textContent = "Request my invitation";
      }
    });
  }

  // Coming back in the same visit after entering: show the confirmation, not the form again.
  try {
    const prev = JSON.parse(sessionStorage.getItem("xmas_entered") || "null");
    if (prev && prev.ok) showDone(prev, true);
  } catch {}
})();
