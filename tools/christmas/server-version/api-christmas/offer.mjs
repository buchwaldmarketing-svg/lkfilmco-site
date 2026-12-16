// POST /api/christmas/offer  { token, action: "view" | "request" }
// The signed token from a successful entry stands in for a second form: a
// "request" sends Lee the entry details as a booking inquiry. Nothing is
// charged and no contract is created here.
import { db, send, readJson, sameOrigin, verify, offerOpen, notifyLee, ipHash } from "../_lib/xmas.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "method" }, { allow: "POST" });
  if (!sameOrigin(req)) return send(res, 403, { error: "origin" });
  try {
    const body = await readJson(req, 4000);
    const data = verify(body.token);
    if (!data?.id) return send(res, 401, { error: "token" });
    if (await db.limited("offer", ipHash(req), 30, 60)) return send(res, 429, { error: "rate" });

    const e = await db.getEntry(data.id);
    if (!e) return send(res, 404, { error: "missing" });

    if (body.action === "view") {
      if (!e.offer_viewed_at) await db.updateEntry(e.id, { offer_viewed_at: new Date().toISOString() });
      return send(res, 200, { ok: true });
    }

    if (body.action === "request") {
      if (!offerOpen()) return send(res, 410, { error: "expired", message: "The Christmas offer ended December 31." });
      if (e.offer_requested_at) return send(res, 200, { ok: true, already: true });
      const patch = { offer_requested_at: new Date().toISOString() };
      if (["new", "qualified", "contacted"].includes(e.status)) patch.status = "offer_requested";
      const updated = await db.updateEntry(e.id, patch);
      await db.audit("offer_requested", e.id, null);
      await notifyLee(updated || e, "offer").catch(() => false);
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: "action" });
  } catch (err) {
    console.error("xmas offer", err.message);
    return send(res, 500, { error: "server", message: "Something went wrong on my end. Please try again in a minute." });
  }
}
