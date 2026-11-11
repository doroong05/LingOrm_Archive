import { randomUUID } from "node:crypto";
import { send, getBody, checkAdmin, header, ipHash, hourKey, redis, redisPipe, safe } from "./_lib/common.js";

const HKEY = "lingorm:reports";
const ID_RE = /^[0-9a-z-]{10,60}$/;
const MAX_REPORTS = 500;
const str = (v, max) => String(v ?? "").slice(0, max);

export default safe(async (req, res) => {
  // 일반 방문자: 제보 접수 (IP당 1시간 5건 제한)
  if (req.method === "POST") {
    const { body, size } = getBody(req);
    if (!body || size > 6000) return send(res, 400, { error: "bad_request" });
    const content = str(body.content, 2000).trim();
    const target = str(body.target, 300).trim();
    if (!content) return send(res, 400, { error: "empty" });

    const rl = `lingorm:rl:${ipHash(req)}:${hourKey()}`;
    const [n] = await redisPipe([["INCR", rl], ["EXPIRE", rl, 3600]]);
    if (Number(n) > 5) return send(res, 429, { error: "rate_limited" });
    if (Number(await redis("HLEN", HKEY)) >= MAX_REPORTS) return send(res, 429, { error: "full" });

    const id = `${String(Date.now()).padStart(13, "0")}-${randomUUID().slice(0, 8)}`;
    await redis("HSET", HKEY, id, JSON.stringify({ id, target: target || "지정 없음", content, date: new Date().toISOString() }));
    return send(res, 200, { ok: true });
  }

  // 이하 관리자 전용
  if (req.method === "GET" || req.method === "DELETE") {
    if (!(await checkAdmin(req, res, header(req, "x-admin-key")))) return;
  }

  if (req.method === "GET") {
    const flat = (await redis("HGETALL", HKEY)) || [];
    const reports = [];
    for (let i = 1; i < flat.length; i += 2) { try { reports.push(JSON.parse(flat[i])); } catch (e) {} }
    reports.sort((a, b) => (a.id < b.id ? -1 : 1));
    return send(res, 200, { reports });
  }

  if (req.method === "DELETE") {
    const u = new URL(req.url, "http://x");
    if (u.searchParams.get("all") === "1") {
      await redis("DEL", HKEY);
      return send(res, 200, { ok: true });
    }
    const id = u.searchParams.get("id") || "";
    if (!ID_RE.test(id)) return send(res, 400, { error: "bad_id" });
    await redis("HDEL", HKEY, id);
    return send(res, 200, { ok: true });
  }

  send(res, 405, { error: "method" });
});
