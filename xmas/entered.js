// "You're entered" page: confirmation + the optional Christmas invitation.
// Reads the signed entry token saved for this visit; no personal details are in the URL.
(() => {
  const $ = (s) => document.querySelector(s);
  const CFG = JSON.parse($("#xmas-config").textContent);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === "1";
  const track = (name, params = {}) => { if (!optedOut) try { window.gtag && gtag("event", name, { campaign: "christmas_giveaway", ...params }); } catch {} };
  const pixel = (kind, name, params = {}) => { if (!optedOut) try { window.fbq && fbq(kind, name, { content_name: "Christmas Giveaway", ...params }); } catch {} };

  // Clear nav over the photo on phones, like the hero on the main page.
  const nav = $("nav");
  const img = $(".xm-done-img");
  if (nav && img) {
    const tick = () => nav.classList.toggle("n-clear", innerWidth < 900 && scrollY < img.offsetHeight - 70);
    tick();
    addEventListener("scroll", tick, { passive: true });
    addEventListener("resize", tick);
  }

  let out = null;
  try { out = JSON.parse(sessionStorage.getItem("xmas_entered") || "null"); } catch {}
  const note = $("#done-note");
  const cta = $("#done-cta");

  if (!out || !out.ok) {
    // Landed here without entering in this visit.
    $("#done-lbl").textContent = "The Christmas Giveaway";
    $("#done-h").innerHTML = "Haven't entered <em>yet?</em>";
    $("#done-body").textContent = "It takes about a minute.";
    cta.innerHTML = '<a class="sx-btn fill" href="/christmas#enter">Enter the giveaway</a>';
    return;
  }

  if (out.duplicate) {
    $("#done-h").innerHTML = "You're already <em>entered.</em>";
    $("#done-body").textContent = `One entry per couple, and yours is in. I'll announce the winner on ${CFG.winnerLabel}.`;
    cta.hidden = true;
    return;
  }

  if (out.first_name) $("#done-name").textContent = `${out.first_name}, `;
  if (!out.eligible) {
    note.hidden = false;
    note.textContent = `Your wedding date is outside this giveaway (${CFG.datesLabel}), so it won't be in the drawing. Your entry is saved.`;
  }
  if (!out.offer_open || !out.lead) { cta.hidden = true; return; }

  const offer = $("#offer");
  offer.hidden = false;
  // The offer request goes to the same Formspree inbox, filled from the entry, so there's no second form.
  const sendRequest = () => {
    const L = out.lead;
    const fd = new FormData();
    fd.append("_subject", `CHRISTMAS OFFER: ${L.name} · ${L.date} · ${L.venue}${L.phone ? " · " + L.phone : ""}`);
    fd.append("form", "Christmas offer request (from a giveaway entry)");
    fd.append("name", L.name);
    fd.append("email", L.email);
    if (L.phone) fd.append("phone", L.phone);
    fd.append("wedding_date", L.date);
    fd.append("venue", L.venue);
    fd.append("message", "Wants the Christmas invitation. Check the date and reach out. Nothing charged, nothing signed.");
    return fetch("https://formspree.io/f/xbdzdwar", { method: "POST", body: fd, headers: { Accept: "application/json" } });
  };

  let seen = false;
  const markSeen = () => { if (seen) return; seen = true; track("xmas_offer_view"); };
  if ("IntersectionObserver" in window) {
    const o = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { o.disconnect(); markSeen(); } }, { threshold: 0.3 });
    o.observe(offer);
  } else markSeen();

  $("#offer-explore").addEventListener("click", (e) => {
    markSeen();
    const more = $("#offer-more");
    more.hidden = false;
    e.currentTarget.setAttribute("aria-expanded", "true");
    e.currentTarget.parentElement.hidden = true;
    track("xmas_offer_click");
    more.querySelector("h3").focus({ preventScroll: true });
    more.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  });

  $("#offer-request").addEventListener("click", async (e) => {
    const b = e.currentTarget;
    const ok = $("#offer-ok");
    b.disabled = true;
    b.textContent = "Sending";
    try {
      const r = await sendRequest();
      if (r.ok) {
        b.parentElement.hidden = true;
        ok.textContent = `Done. I have your details from your entry, so there's nothing else to fill out. I'll ${out.has_phone ? "text" : "email"} you within a day to check your date. Nothing is charged and nothing is signed until you say yes.`;
        track("xmas_offer_request");
        track("generate_lead", { method: "christmas_offer" });
        pixel("track", "Contact", { content_category: "christmas_offer" });
        return;
      }
      ok.innerHTML = 'That didn\'t go through. Text me at <a href="sms:+12145774801">214-577-4801</a> and I\'ll take care of it.';
    } catch {
      ok.innerHTML = 'That didn\'t go through. Text me at <a href="sms:+12145774801">214-577-4801</a> and I\'ll take care of it.';
    }
    b.disabled = false;
    b.textContent = "Request my invitation";
  });
})();
