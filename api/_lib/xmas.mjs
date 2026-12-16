// Shared server code for The Christmas Giveaway.
// Storage: Supabase over its REST API (service role key, server only).
// For local testing set XMAS_STORE=file to use a JSON file instead.
import crypto from "node:crypto";
import fs from "node:fs";
import { CONFIG } from "./xmas-config.mjs";

export { CONFIG };

const env = (k, d = "") => process.env[k] ?? d;

// ---------- http helpers ----------
export async function readJson(req, limit = 20000) {
  if (req.body && typeof req.body === "object") return req.body;
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error("too_large"), { status: 413 });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error("bad_json"), { status: 400 });
  }
}

export function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-robots-tag", "noindex");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

export function clientIp(req) {
  const xf = req.headers["x-forwarded-for"];
  return (Array.isArray(xf) ? xf[0] : xf || "").split(",")[0].trim() || req.socket?.remoteAddress || "0";
}

// One-way hash so raw IPs are never stored.
export function ipHash(req) {
  return crypto.createHmac("sha256", secret()).update(clientIp(req)).digest("hex").slice(0, 32);
}

// Only accept JSON posts from our own pages.
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetch from some browsers omits it; cookies + JSON body still required
  try {
    const host = new URL(origin).host;
    return host === req.headers.host || host === req.headers["x-forwarded-host"];
  } catch {
    return false;
  }
}

// ---------- signing ----------
function secret() {
  const s = env("XMAS_SECRET");
  if (!s || s.length < 32) throw Object.assign(new Error("XMAS_SECRET missing"), { status: 500 });
  return s;
}

export function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${mac}`;
}

export function verify(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const [body, mac] = token.split(".");
  const want = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

// ---------- time (America/Chicago) ----------
export const now = () => new Date();
export const entriesOpen = (d = now()) =>
  d >= new Date(CONFIG.entries_open) && d <= new Date(CONFIG.entries_close);
export const offerOpen = (d = now()) => d <= new Date(CONFIG.offer.expires);

export function todayChicago() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" }).format(now());
}

// ---------- validation ----------
export function normEmail(email) {
  let e = String(email || "").trim().toLowerCase();
  const at = e.lastIndexOf("@");
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === "googlemail.com") domain = "gmail.com";
  local = local.split("+")[0];
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return `${local}@${domain}`;
}

const clean = (v, max) => {
  if (v == null) return "";
  return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
};

export const BUDGETS = [
  "Under $1,500",
  "$1,500–$2,500",
  "$2,500–$3,500",
  "$3,500–$5,000",
  "$5,000+",
  "Still figuring it out",
];

export function validateEntry(input) {
  const errors = {};
  const v = {
    first_name: clean(input.first_name, 60),
    last_name: clean(input.last_name, 60),
    partner_name: clean(input.partner_name, 120),
    email: clean(input.email, 160),
    phone: clean(input.phone, 30),
    wedding_date: clean(input.wedding_date, 10),
    venue: clean(input.venue, 160),
    has_videographer: clean(input.has_videographer, 3).toLowerCase(),
    budget: clean(input.budget, 40),
    instagram: clean(input.instagram, 40).replace(/^@+/, ""),
    story: clean(input.story, 2000),
  };
  if (!v.first_name) errors.first_name = "Add your first name.";
  if (!v.last_name) errors.last_name = "Add your last name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) errors.email = "Check your email address.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.wedding_date) || Number.isNaN(Date.parse(v.wedding_date))) {
    errors.wedding_date = "Add your wedding date.";
  }
  if (!v.venue) errors.venue = "Add your venue or city.";
  if (!["yes", "no"].includes(v.has_videographer)) errors.has_videographer = "Pick yes or no.";
  if (v.budget && !BUDGETS.includes(v.budget)) errors.budget = "Pick a budget from the list.";
  if (v.phone) {
    const digits = v.phone.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) errors.phone = "Check your phone number.";
  }
  if (v.instagram && !/^[A-Za-z0-9._]{1,30}$/.test(v.instagram)) errors.instagram = "Check your Instagram username.";
  if (input.rules !== true) errors.rules = "Please confirm you read the official rules.";
  const sms = input.sms_consent === true;
  if (sms && !v.phone) errors.phone = "Add a phone number for text messages, or leave texts unchecked.";
  return { ok: Object.keys(errors).length === 0, errors, value: v };
}

export function dateEligible(iso) {
  const { from, to } = CONFIG.eligible_wedding_dates;
  return iso >= from && iso <= to;
}

// ---------- storage ----------
const useFile = () => env("XMAS_STORE") === "file";

async function sb(path, { method = "GET", body, prefer, range } = {}) {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw Object.assign(new Error("database not configured"), { status: 503 });
  const headers = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };
  if (prefer) headers.prefer = prefer;
  if (range) headers.range = range;
  const r = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
  const text = await r.text();
  const data = text ? JSON.parse(text) : null;
  if (!r.ok) throw Object.assign(new Error(data?.message || `db ${r.status}`), { status: 500, code: data?.code, db: true });
  return data;
}

// Tiny JSON file store with the same shape, for local tests only.
function fileDb() {
  const p = env("XMAS_FILE", "/tmp/xmas-db.json");
  const load = () => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : { entries: [], dates: [], attempts: [], audit: [] });
  const save = (db) => fs.writeFileSync(p, JSON.stringify(db, null, 2));
  return { load, save };
}

export const db = {
  async insertEntry(row) {
    if (useFile()) {
      const f = fileDb();
      const d = f.load();
      if (d.entries.some((e) => e.email_norm === row.email_norm)) return { duplicate: true };
      const e = { id: crypto.randomUUID(), created_at: now().toISOString(), status: "new", eligible: true, ...row };
      d.entries.push(e);
      f.save(d);
      return { entry: e };
    }
    try {
      const [e] = await sb("xmas_entries", { method: "POST", body: row, prefer: "return=representation" });
      return { entry: e };
    } catch (err) {
      if (err.code === "23505") return { duplicate: true };
      throw err;
    }
  },

  async getEntry(id) {
    if (useFile()) return fileDb().load().entries.find((e) => e.id === id) || null;
    const rows = await sb(`xmas_entries?id=eq.${encodeURIComponent(id)}&select=*`);
    return rows[0] || null;
  },

  async updateEntry(id, patch) {
    if (useFile()) {
      const f = fileDb();
      const d = f.load();
      const e = d.entries.find((x) => x.id === id);
      if (!e) return null;
      Object.assign(e, patch);
      f.save(d);
      return e;
    }
    const rows = await sb(`xmas_entries?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", body: patch, prefer: "return=representation" });
    return rows[0] || null;
  },

  async listEntries() {
    if (useFile()) return fileDb().load().entries.slice().sort((a, b) => b.created_at.localeCompare(a.created_at));
    const out = [];
    for (let from = 0; ; from += 1000) {
      const rows = await sb("xmas_entries?select=*&order=created_at.desc", { range: `${from}-${from + 999}` });
      out.push(...rows);
      if (rows.length < 1000) break;
    }
    return out;
  },

  async dateStatus(date) {
    if (useFile()) return fileDb().load().dates.find((x) => x.date === date)?.status || null;
    const rows = await sb(`xmas_dates?date=eq.${encodeURIComponent(date)}&select=status`);
    return rows[0]?.status || null;
  },

  async listDates() {
    if (useFile()) return fileDb().load().dates.slice().sort((a, b) => a.date.localeCompare(b.date));
    return sb("xmas_dates?select=*&order=date.asc");
  },

  async setDate(date, status, note) {
    if (useFile()) {
      const f = fileDb();
      const d = f.load();
      d.dates = d.dates.filter((x) => x.date !== date);
      if (status) d.dates.push({ date, status, note: note || null, updated_at: now().toISOString() });
      f.save(d);
      return;
    }
    if (!status) return sb(`xmas_dates?date=eq.${encodeURIComponent(date)}`, { method: "DELETE" });
    return sb("xmas_dates?on_conflict=date", {
      method: "POST",
      body: { date, status, note: note || null, updated_at: now().toISOString() },
      prefer: "resolution=merge-duplicates",
    });
  },

  // Counts recent attempts for this IP and records this one. Returns true if over the limit.
  async limited(kind, hash, max, minutes) {
    const since = new Date(Date.now() - minutes * 60000).toISOString();
    if (useFile()) {
      const f = fileDb();
      const d = f.load();
      const n = d.attempts.filter((a) => a.kind === kind && a.ip_hash === hash && a.at >= since).length;
      d.attempts.push({ kind, ip_hash: hash, at: now().toISOString() });
      f.save(d);
      return n >= max;
    }
    const rows = await sb(
      `xmas_attempts?kind=eq.${kind}&ip_hash=eq.${hash}&at=gte.${encodeURIComponent(since)}&select=id`,
      { range: `0-${max}` },
    );
    await sb("xmas_attempts", { method: "POST", body: { kind, ip_hash: hash } });
    return rows.length >= max;
  },

  async audit(action, entry_id, detail) {
    if (useFile()) {
      const f = fileDb();
      const d = f.load();
      d.audit.push({ id: d.audit.length + 1, at: now().toISOString(), action, entry_id: entry_id || null, detail: detail || null });
      f.save(d);
      return;
    }
    await sb("xmas_audit", { method: "POST", body: { action, entry_id: entry_id || null, detail: detail || null } });
  },

  async listAudit() {
    if (useFile()) return fileDb().load().audit.slice().reverse();
    return sb("xmas_audit?select=*&order=at.desc&limit=200");
  },
};

// ---------- email ----------
// Resend (https://resend.com) over plain fetch. Without RESEND_API_KEY, Lee's
// new-entry alert falls back to the site's existing Formspree form and the
// entrant confirmation is skipped (logged as not sent).
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export async function sendEmail({ to, subject, html, text, replyTo }) {
  const key = env("RESEND_API_KEY");
  if (!key) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env("XMAS_FROM", "Lee at LK Film Co. <hello@lkfilmco.com>"),
      to: [to],
      subject,
      html,
      text,
      reply_to: replyTo || env("XMAS_REPLY_TO", CONFIG.contact.email),
    }),
    signal: AbortSignal.timeout(8000),
  });
  return r.ok;
}

export function prettyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

export function entrantEmail(e) {
  const subject = "You're entered: The Christmas Giveaway";
  const text = `${e.first_name},

You're officially entered in The Christmas Giveaway by LK Film Co.

Wedding date: ${prettyDate(e.wedding_date)}
Venue or city: ${e.venue}

I'll announce the winner on December 28, 2026. If it's you, I'll reach out by email and text.

Official rules: https://www.lkfilmco.com/christmas/rules

Lee
LK Film Co.`;
  const html = `<div style="font-family:Georgia,serif;color:#2a0a10;max-width:520px;line-height:1.6;font-size:16px">
<p style="font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:.2em;color:#871023;font-weight:700">LK FILM CO.</p>
<p>${esc(e.first_name)},</p>
<p>You're officially entered in <i>The Christmas Giveaway</i>.</p>
<p>Wedding date: ${esc(prettyDate(e.wedding_date))}<br>Venue or city: ${esc(e.venue)}</p>
<p>I'll announce the winner on December 28, 2026. If it's you, I'll reach out by email and text.</p>
<p><a href="https://www.lkfilmco.com/christmas/rules" style="color:#871023">Official rules</a></p>
<p>Lee<br>LK Film Co.</p></div>`;
  return { subject, text, html };
}

function leeSummary(e, headline) {
  const lines = [
    `Name: ${e.first_name} ${e.last_name}`,
    e.partner_name ? `Partner: ${e.partner_name}` : "",
    `Email: ${e.email}`,
    e.phone ? `Phone: ${e.phone}` : "",
    `Wedding date: ${prettyDate(e.wedding_date)}`,
    `Venue or city: ${e.venue}`,
    `Booked a videographer already: ${e.has_videographer}`,
    e.budget ? `Budget: ${e.budget}` : "",
    e.instagram ? `Instagram: @${e.instagram}` : "",
    e.story ? `Story: ${e.story}` : "",
    `Email OK: ${e.email_consent ? "yes" : "no"} · Texts OK: ${e.sms_consent ? "yes" : "no"}`,
    `Source: ${e.utm_source || e.source || "direct"}${e.utm_campaign ? ` / ${e.utm_campaign}` : ""}`,
  ];
  return `${headline}\n\n${lines.filter(Boolean).join("\n")}\n\nDashboard: https://www.lkfilmco.com/admin/christmas`;
}

export async function notifyLee(e, kind) {
  const headline =
    kind === "offer"
      ? `CHRISTMAS OFFER REQUEST: ${e.first_name} ${e.last_name} wants the Christmas invitation. Text them to check the date.`
      : `New Christmas Giveaway entry: ${e.first_name} ${e.last_name}`;
  const subject =
    kind === "offer"
      ? `CHRISTMAS OFFER: ${e.first_name} ${e.last_name} · ${prettyDate(e.wedding_date)} · ${e.venue}`
      : `GIVEAWAY ENTRY: ${e.first_name} ${e.last_name} · ${prettyDate(e.wedding_date)} · ${e.venue}`;
  const text = leeSummary(e, headline);
  const to = env("XMAS_NOTIFY_TO");
  if (to && (await sendEmail({ to, subject, text, html: `<pre style="font:14px/1.5 Menlo,monospace;white-space:pre-wrap">${esc(text)}</pre>`, replyTo: e.email }))) return true;
  const fs_id = env("XMAS_FORMSPREE_ID");
  if (!fs_id) return false;
  const r = await fetch(`https://formspree.io/f/${fs_id}`, {
    method: "POST",
    headers: { accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ _subject: subject, email: e.email, message: text }),
    signal: AbortSignal.timeout(8000),
  });
  return r.ok;
}
