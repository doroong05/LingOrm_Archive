import { send, checkAdmin, header, safe } from "./_lib/common.js";

// YouTube API 키는 서버 환경변수(YOUTUBE_API_KEY)에만 두고, 관리자만 조회할 수 있습니다.
const YT_RE = /^[\w-]{6,20}$/;

export default safe(async (req, res) => {
  if (req.method !== "GET") return send(res, 405, { error: "method" });
  if (!(await checkAdmin(req, res, header(req, "x-admin-key")))) return;

  const id = new URL(req.url, "http://x").searchParams.get("id") || "";
  if (!YT_RE.test(id)) return send(res, 400, { error: "bad_id" });

  const key = process.env.YOUTUBE_API_KEY;
  try {
    if (key) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}&part=snippet`);
      const d = await r.json();
      const sn = d?.items?.[0]?.snippet;
      if (sn) return send(res, 200, { title: sn.title, publishedAt: new Date(sn.publishedAt).getTime() });
    }
    const r2 = await fetch(`https://noembed.com/embed?url=${encodeURIComponent("https://www.youtube.com/watch?v=" + id)}`);
    const d2 = await r2.json();
    if (d2?.title) return send(res, 200, { title: d2.title, publishedAt: null });
  } catch (e) {}
  send(res, 200, { title: null, publishedAt: null });
});
