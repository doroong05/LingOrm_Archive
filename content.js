import { send, getBody, checkAdmin, header, redis, safe } from "./_lib/common.js";

// 관리자가 아카이빙한 카테고리/영상 목록의 "정본"을 서버에 저장합니다.
// 방문자는 읽기만 하고, CDN이 30초간 캐시하므로 접속이 몰려도 서버 부담이 거의 없습니다.
const KEY = "lingorm:content";
const ID_RE = /^[\w-]{1,64}$/;
const YT_RE = /^[\w-]{6,20}$/;
const MAX_BYTES = 900 * 1024; // Upstash 무료 요청 크기 한도(1MB) 안쪽
const str = (v, max) => String(v ?? "").slice(0, max);

function sanitize(body) {
  if (!Array.isArray(body.categories) || !Array.isArray(body.posts)) throw new Error("shape");
  if (body.categories.length > 300 || body.posts.length > 20000) throw new Error("too_many");

  const categories = body.categories.map((c) => {
    if (!c || !ID_RE.test(String(c.id))) throw new Error("category_id");
    const subs = Array.isArray(c.subCategories) ? c.subCategories : [];
    if (subs.length > 300) throw new Error("too_many");
    return {
      id: String(c.id),
      name: str(c.name, 200),
      subCategories: subs.map((s) => {
        if (!s || !ID_RE.test(String(s.id))) throw new Error("subcategory_id");
        return { id: String(s.id), name: str(s.name, 200) };
      }),
    };
  });

  const posts = body.posts.map((p) => {
    if (!p || !ID_RE.test(String(p.id)) || !YT_RE.test(String(p.youtubeId))) throw new Error("post_id");
    const ts = Number(p.uploadTimestamp);
    return {
      id: String(p.id),
      author: str(p.author, 100),
      handle: str(p.handle, 100),
      avatar: "profile.jpg",
      timestamp: str(p.timestamp, 40),
      uploadTimestamp: Number.isFinite(ts) ? ts : null,
      title: str(p.title, 500),
      youtubeId: String(p.youtubeId),
      parentCategoryId: str(p.parentCategoryId, 64),
      subCategoryId: p.subCategoryId ? str(p.subCategoryId, 64) : null,
      isWatched: false,
    };
  });
  return { categories, posts };
}

export default safe(async (req, res) => {
  if (req.method === "GET") {
    const fresh = String(req.url || "").includes("fresh=");
    let data = null;
    try {
      const raw = await redis("GET", KEY);
      data = raw ? JSON.parse(raw) : null;
    } catch (e) {
      // 저장소 장애 시에도 방문자는 화면에 내장된 기본 목록을 보게 됩니다
      return send(res, 200, { empty: true });
    }
    return send(res, 200, data || { empty: true },
      fresh ? {} : { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" });
  }

  if (req.method === "POST") {
    if (!(await checkAdmin(req, res, header(req, "x-admin-key")))) return;
    const { body, size } = getBody(req);
    if (!body) return send(res, 400, { error: "invalid" });
    if (size > MAX_BYTES) return send(res, 413, { error: "too_large" });

    let clean;
    try { clean = sanitize(body); }
    catch (e) { return send(res, 400, { error: "invalid", detail: String(e.message || e) }); }

    // 낡은 화면(다른 탭/기기)이 최신 데이터를 덮어쓰는 사고 방지
    const raw = await redis("GET", KEY);
    const current = raw ? JSON.parse(raw) : null;
    if (current && Number(body.baseVersion) !== Number(current.version)) {
      return send(res, 409, { error: "conflict", currentVersion: current.version });
    }

    const version = Date.now();
    await redis("SET", KEY, JSON.stringify({ version, ...clean }));
    return send(res, 200, { ok: true, version });
  }

  send(res, 405, { error: "method" });
});
