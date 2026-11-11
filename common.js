import { createHash, timingSafeEqual } from "node:crypto";

const sha = (s) => createHash("sha256").update(String(s)).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Redis (Upstash) REST ----
const redisUrl = () => process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const redisToken = () => process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export async function redisPipe(cmds) {
  const url = redisUrl(), token = redisToken();
  if (!url || !token) throw new Error("redis_not_configured");
  const r = await fetch(url.replace(/\/$/, "") + "/pipeline", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error("redis_http_" + r.status);
  const arr = await r.json();
  return arr.map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}
export const redis = async (...cmd) => (await redisPipe([cmd]))[0];

// ---- 응답/요청 도우미 ----
export function send(res, status, obj, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const k of Object.keys(headers)) res.setHeader(k, headers[k]);
  res.end(JSON.stringify(obj));
}

export function getBody(req) {
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { return { body: null, size: b.length }; } }
  if (!b || typeof b !== "object") return { body: null, size: 0 };
  return { body: b, size: JSON.stringify(b).length };
}

export function ipHash(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "unknown").split(",")[0].trim();
  return createHash("sha256").update(ip + "|" + (process.env.ADMIN_PASSWORD || "")).digest("hex").slice(0, 24);
}

export const hourKey = () => new Date().toISOString().slice(0, 13);
export const header = (req, name) => String(req.headers[name] || "");

// 관리자 인증. 통과하면 true, 아니면 응답을 보내고 false.
// 비밀번호는 서버 환경변수(ADMIN_PASSWORD)에만 있고, 소스에는 없습니다.
// 같은 IP에서 1시간에 10번 틀리면 잠깁니다.
export async function checkAdmin(req, res, given) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) { send(res, 503, { error: "not_configured" }); return false; }

  const key = `lingorm:fail:${ipHash(req)}:${hourKey()}`;
  const fails = Number((await redis("GET", key)) || 0);
  if (fails >= 10) { send(res, 429, { error: "locked" }); return false; }

  const g = String(given ?? "").trim();
  if (g && timingSafeEqual(sha(g), sha(secret.trim()))) return true;

  await redisPipe([["INCR", key], ["EXPIRE", key, 3600]]);
  await sleep(400);
  send(res, 401, { error: "unauthorized" });
  return false;
}

// 핸들러 공통 보호막: 예상 못한 오류가 나도 서버가 죽지 않고 500으로 응답
export const safe = (fn) => async (req, res) => {
  try { await fn(req, res); }
  catch (e) { try { send(res, 500, { error: "server", detail: String(e.message || e).slice(0, 80) }); } catch (_) {} }
};
