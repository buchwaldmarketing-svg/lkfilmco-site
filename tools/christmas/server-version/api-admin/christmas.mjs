// /api/admin/christmas : the private dashboard's API. Passcode login, signed
// HttpOnly cookie, every read and write happens here on the server.
import crypto from "node:crypto";
import { CONFIG, db, send, readJson, sameOrigin, sign, verify, ipHash, todayChicago } from "../_lib/xmas.mjs";

const COOKIE = "xmas_admin";
const HOURS = 12;
const STATUSES = ["new", "qualified", "contacted", "offer_requested", "booked", "not_a_fit"];

function session(req) {
  const raw = req.headers.cookie || "";
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  const data = m ? verify(decodeURIComponent(m[1])) : null;
  return data?.admin === true ? data : null;
}

function cookie(value, maxAge) {
  const secure = process.env.XMAS_INSECURE_COOKIE === "1" ? "" : "; Secure";
  return `${COOKIE}=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function passcodeOk(given) {
  const want = process.env.XMAS_ADMIN_PASSCODE || "";
  if (want.length < 10) return false; // refuse to run with a weak or missing passcode
  const a = crypto.createHash("sha256").update(String(given || "")).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

// Pool for the drawing: every entry marked eligible, received before entries closed,
// not already drawn. Test entries only count while the campaign is in preview.
function drawPool(entries) {
  const close = new Date(CONFIG.entries_close).getTime();
  return entries
    .filter((e) => e.eligible && !e.winner_rank && new Date(e.created_at).getTime() <= close)
    .filter((e) => (CONFIG.status === "live" ? !e.is_test : true))
    .sort((a, b) => a.id.localeCompare(b.id));
}
const poolHash = (pool) => crypto.createHash("sha256").update(pool.map((e) => e.id).join(",")).digest("hex");

const CSV_COLS = [
  "created_at", "first_name", "last_name", "partner_name", "email", "phone", "wedding_date", "venue",
  "has_videographer", "budget", "instagram", "story", "email_consent", "email_consent_at", "sms_consent",
  "sms_consent_at", "status", "eligible", "ineligible_reason", "offer_viewed_at", "offer_requested_at",
  "booked_at", "booked_with_offer", "contract_value", "notes", "source", "referrer", "landing_path",
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "winner_rank", "is_test", "id",
];
function csvCell(v) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default async function handler(req, res) {
  const url = new URL(req.url, "http://x");
  const action = url.searchParams.get("action") || "";
  res.setHeader("x-frame-options", "DENY");

  try {
    if (req.method === "POST" && !sameOrigin(req)) return send(res, 403, { error: "origin" });

    if (action === "login" && req.method === "POST") {
      if (await db.limited("admin_login", ipHash(req), 8, 15)) return send(res, 429, { error: "rate", message: "Too many tries. Wait 15 minutes." });
      const body = await readJson(req, 2000);
      if (!passcodeOk(body.passcode)) {
        await db.audit("admin_login_failed", null, null);
        return send(res, 401, { error: "passcode", message: "That passcode didn't work." });
      }
      const token = sign({ admin: true, exp: Date.now() + HOURS * 3600 * 1000 });
      await db.audit("admin_login", null, null);
      return send(res, 200, { ok: true }, { "set-cookie": cookie(encodeURIComponent(token), HOURS * 3600) });
    }

    if (action === "logout") return send(res, 200, { ok: true }, { "set-cookie": cookie("", 0) });

    if (!session(req)) return send(res, 401, { error: "auth" });

    if (action === "session") return send(res, 200, { ok: true, status: CONFIG.status, config: { offer: CONFIG.offer, entries_close: CONFIG.entries_close } });

    if (action === "data" && req.method === "GET") {
      const [entries, dates, audit] = await Promise.all([db.listEntries(), db.listDates(), db.listAudit()]);
      const pool = drawPool(entries);
      return send(res, 200, { status: CONFIG.status, entries, dates, audit, today: todayChicago(), draw: { eligible: pool.length } });
    }

    if (action === "export" && req.method === "GET") {
      const entries = await db.listEntries();
      const csv = [CSV_COLS.join(","), ...entries.map((e) => CSV_COLS.map((c) => csvCell(e[c])).join(","))].join("\r\n");
      await db.audit("export_csv", null, { rows: entries.length });
      res.statusCode = 200;
      res.setHeader("content-type", "text/csv; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.setHeader("content-disposition", `attachment; filename="christmas-giveaway-${todayChicago()}.csv"`);
      return res.end(`﻿${csv}`);
    }

    if (req.method !== "POST") return send(res, 405, { error: "method" });
    const body = await readJson(req);

    if (action === "update") {
      const e = await db.getEntry(String(body.id || ""));
      if (!e) return send(res, 404, { error: "missing" });
      const patch = {};
      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status)) return send(res, 422, { error: "status" });
        patch.status = body.status;
        if (body.status === "booked" && !e.booked_at) patch.booked_at = new Date().toISOString();
        if (body.status !== "booked" && e.booked_at) patch.booked_at = null;
      }
      if (body.eligible !== undefined) patch.eligible = body.eligible === true;
      if (body.ineligible_reason !== undefined) patch.ineligible_reason = String(body.ineligible_reason || "").slice(0, 200) || null;
      if (body.booked_with_offer !== undefined) patch.booked_with_offer = body.booked_with_offer === true;
      if (body.contract_value !== undefined) {
        const n = body.contract_value === "" || body.contract_value == null ? null : Number(body.contract_value);
        if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100000)) return send(res, 422, { error: "contract_value" });
        patch.contract_value = n;
      }
      if (body.notes !== undefined) patch.notes = String(body.notes || "").slice(0, 2000) || null;
      const updated = await db.updateEntry(e.id, patch);
      await db.audit("entry_updated", e.id, { fields: Object.keys(patch), status: patch.status });
      return send(res, 200, { ok: true, entry: updated });
    }

    if (action === "date") {
      const date = String(body.date || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 422, { error: "date" });
      const status = body.status === "booked" || body.status === "held" ? body.status : null;
      await db.setDate(date, status, String(body.note || "").slice(0, 200));
      // Keep entry eligibility in step with the calendar.
      const REASON = "Wedding date already booked";
      const affected = (await db.listEntries()).filter((e) => e.wedding_date === date);
      for (const e of affected) {
        if (status === "booked" && e.eligible) await db.updateEntry(e.id, { eligible: false, ineligible_reason: REASON });
        if (status !== "booked" && !e.eligible && e.ineligible_reason === REASON) await db.updateEntry(e.id, { eligible: true, ineligible_reason: null });
      }
      await db.audit("date_set", null, { date, status, entries_on_date: affected.length });
      return send(res, 200, { ok: true });
    }

    if (action === "draw_preview") {
      const pool = drawPool(await db.listEntries());
      return send(res, 200, { ok: true, eligible: pool.length, min: CONFIG.min_entries || 1, pool_hash: poolHash(pool) });
    }

    if (action === "draw_confirm") {
      if (body.confirm !== "DRAW") return send(res, 422, { error: "confirm", message: 'Type DRAW to confirm.' });
      const entries = await db.listEntries();
      const pool = drawPool(entries);
      const min = CONFIG.min_entries || 1;
      const alreadyDrawn = entries.some((e) => e.winner_rank);
      if (!alreadyDrawn && pool.length < min) {
        return send(res, 409, { error: "minimum", message: `The drawing needs at least ${min} eligible entries. You have ${pool.length}. Extend entries and push the drawing back.` });
      }
      if (!pool.length) return send(res, 409, { error: "empty", message: "No eligible entries to draw from." });
      const hash = poolHash(pool);
      if (hash !== body.pool_hash) {
        return send(res, 409, { error: "changed", message: "Entries changed since you opened the drawing. Review the count again." });
      }
      const index = crypto.randomInt(pool.length); // uniform: every eligible entry has the same odds
      const winner = pool[index];
      const rank = Math.max(0, ...entries.map((e) => e.winner_rank || 0)) + 1;
      await db.updateEntry(winner.id, { winner_rank: rank });
      await db.audit("winner_drawn", winner.id, {
        rank,
        pool_size: pool.length,
        pool_hash: hash,
        index,
        method: "node crypto.randomInt over eligible entries sorted by id",
        note: rank === 1 ? "Winner. Not contacted or published automatically." : "Alternate. Not contacted or published automatically.",
      });
      return send(res, 200, {
        ok: true,
        rank,
        pool_size: pool.length,
        winner: { id: winner.id, first_name: winner.first_name, last_name: winner.last_name, email: winner.email, phone: winner.phone, wedding_date: winner.wedding_date, venue: winner.venue },
      });
    }

    return send(res, 400, { error: "action" });
  } catch (err) {
    console.error("xmas admin", err.message);
    return send(res, err.status === 503 ? 503 : 500, { error: "server", message: err.status === 503 ? "Database isn't connected yet." : "Server error." });
  }
}
