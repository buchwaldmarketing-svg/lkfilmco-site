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
  if (out.emailed) { note.hidden = false; note.textContent = "A confirmation is on its way to your inbox."; }

  if (out.date_status === "booked") {
    note.hidden = false;
    note.textContent = "Heads up: I'm already booked on your wedding date, so this entry can't win the film. I'm sorry, and thank you for entering.";
    cta.hidden = true;
    return;
  }
  if (!out.eligible) {
    note.hidden = false;
    note.textContent = `Your wedding date is outside this giveaway (${CFG.datesLabel}), so it won't be in the drawing. Your entry is saved.`;
  }
  if (!out.offer_open || !out.token) { cta.hidden = true; return; }

  const offer = $("#offer");
  offer.hidden = false;
  const post = (action) => fetch("/api/christmas/offer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: out.token, action }) });

  let seen = false;
  const markSeen = () => { if (seen) return; seen = true; track("xmas_offer_view"); post("view").catch(() => {}); };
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
      const r = await post("request");
      const o = await r.json().catch(() => ({}));
      if (r.ok) {
        b.parentElement.hidden = true;
        ok.textContent = `Done. I have your details from your entry, so there's nothing else to fill out. I'll ${out.has_phone ? "text" : "email"} you within a day to check your date. Nothing is charged and nothing is signed until you say yes.`;
        track("xmas_offer_request");
        track("generate_lead", { method: "christmas_offer" });
        pixel("track", "Contact", { content_category: "christmas_offer" });
        return;
      }
      ok.textContent = o.message || "That didn't go through. Text me and I'll take care of it.";
    } catch {
      ok.textContent = "You look offline. Try again in a moment.";
    }
    b.disabled = false;
    b.textContent = "Request my invitation";
  });
})();
