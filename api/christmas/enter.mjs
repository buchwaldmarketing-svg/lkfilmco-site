// POST /api/christmas/enter : one giveaway entry per normalized email.
import {
  CONFIG, db, send, readJson, ipHash, sameOrigin, validateEntry, normEmail, entriesOpen,
  offerOpen, sign, entrantEmail, sendEmail, notifyLee, dateEligible,
} from "../_lib/xmas.mjs";

const SOURCE_MAX = 200;
export const DATE_BOOKED = "Wedding date already booked";
const cut = (v, n = SOURCE_MAX) => (v == null ? null : String(v).slice(0, n) || null);

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method" }, { allow: "POST" });
  if (!sameOrigin(req)) return send(res, 403, { error: "origin" });
  if (!(req.headers["content-type"] || "").includes("application/json")) return send(res, 415, { error: "type" });

  try {
    const body = await readJson(req);

    // Spam traps: a hidden field people never fill, and a minimum time on the form.
    if (body.website) return send(res, 200, { ok: true, token: null, spam: true });
    if (typeof body.elapsed_ms === "number" && body.elapsed_ms < 2500) {
      return send(res, 400, { error: "too_fast", message: "Please take a second look at the form and send it again." });
    }

    if (!entriesOpen()) {
      return send(res, 410, { error: "closed", message: "Entries for The Christmas Giveaway are closed." });
    }

    const hash = ipHash(req);
    if (await db.limited("enter", hash, 10, 60)) {
      return send(res, 429, { error: "rate", message: "Too many tries from this connection. Please wait an hour and try again." });
    }

    const { ok, errors, value } = validateEntry(body);
    if (!ok) return send(res, 422, { error: "invalid", errors });

    const at = new Date().toISOString();
    const t = body.tracking && typeof body.tracking === "object" ? body.tracking : {};
    const row = {
      ...value,
      partner_name: value.partner_name || null,
      phone: value.phone || null,
      budget: value.budget || null,
      instagram: value.instagram || null,
      story: value.story || null,
      email_norm: normEmail(value.email),
      rules_accepted_at: at,
      email_consent: body.email_consent === true,
      email_consent_at: body.email_consent === true ? at : null,
      sms_consent: body.sms_consent === true,
      sms_consent_at: body.sms_consent === true ? at : null,
      source: cut(t.source, 80),
      referrer: cut(t.referrer),
      landing_path: cut(t.landing_path),
      utm_source: cut(t.utm_source, 100),
      utm_medium: cut(t.utm_medium, 100),
      utm_campaign: cut(t.utm_campaign, 100),
      utm_term: cut(t.utm_term, 100),
      utm_content: cut(t.utm_content, 100),
      ip_hash: hash,
      user_agent: cut(req.headers["user-agent"], 300),
      eligible: dateEligible(value.wedding_date),
      ineligible_reason: dateEligible(value.wedding_date) ? null : "Wedding date outside the eligible range",
      is_test: CONFIG.status !== "live",
    };

    // A date already booked on Lee's calendar can't be filmed, so it can't win the film.
    const booked = (await db.dateStatus(value.wedding_date)) === "booked";
    if (booked && row.eligible) {
      row.eligible = false;
      row.ineligible_reason = DATE_BOOKED;
    }

    const result = await db.insertEntry(row);
    if (result.duplicate) {
      await db.audit("duplicate_attempt", null, null);
      // Same answer whether or not we know the address, beyond "already entered". No data echoed back.
      return send(res, 409, { error: "duplicate", message: "You're already entered with this email. One entry per couple." });
    }
    const e = result.entry;
    await db.audit("entry_created", e.id, { source: row.utm_source || row.source || null });

    const token = sign({ id: e.id, exp: Date.now() + 1000 * 60 * 60 * 24 * 21 });

    // Emails run after the entry is safely stored; a mail failure never loses an entry.
    const mail = entrantEmail(e);
    const [sent] = await Promise.allSettled([
      sendEmail({ to: e.email, ...mail }),
      notifyLee(e, "entry"),
    ]);
    const emailed = sent.status === "fulfilled" && sent.value === true;
    if (emailed) await db.updateEntry(e.id, { confirmation_sent: true });

    return send(res, 200, {
      ok: true,
      token,
      first_name: e.first_name,
      has_phone: Boolean(e.phone),
      emailed,
      eligible: e.eligible,
      date_status: booked ? "booked" : "open",
      offer_open: offerOpen(),
    });
  } catch (err) {
    console.error("xmas enter", err.message);
    return send(res, err.status && err.status < 500 ? err.status : 500, {
      error: "server",
      message: "Something went wrong on my end. Please try again in a minute.",
    });
  }
}
