import { send, getBody, checkAdmin, safe } from "./_lib/common.js";

export default safe(async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  const { body, size } = getBody(req);
  if (!body || size > 512) return send(res, 400, { error: "bad_request" });
  if (await checkAdmin(req, res, body.password)) send(res, 200, { ok: true });
});
