import { send, getBody, checkAdmin, header, redisPipe, safe } from "./_lib/common.js";

// 방문자 1명 = 브라우저별 랜덤 ID 1개. Redis 집합(SET)에 넣으므로 같은 사람이
// 여러 번 보내도 중복되지 않고, 동시에 많은 사람이 접속해도 숫자가 틀어지지 않습니다.
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const kstDate = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export default safe(async (req, res) => {
  if (req.method === "POST") {
    try {
      const { body, size } = getBody(req);
      if (!body || size > 512) return send(res, 400, { ok: false });
      const id = body.id;
      if (typeof id !== "string" || !ID_RE.test(id)) return send(res, 400, { ok: false });
      const day = kstDate();
      await redisPipe([
        ["SADD", "lingorm:v:all", id],
        ["SADD", `lingorm:v:day:${day}`, id],
      ]);
      return send(res, 200, { ok: true });
    } catch (e) {
      return send(res, 200, { ok: false }); // 집계 실패가 사이트 이용에 영향을 주지 않도록
    }
  }

  if (req.method === "GET") {
    if (!(await checkAdmin(req, res, header(req, "x-admin-key")))) return;
    const day = kstDate();
    const [total, today] = await redisPipe([["SCARD", "lingorm:v:all"], ["SCARD", `lingorm:v:day:${day}`]]);
    return send(res, 200, { today: Number(today), total: Number(total), date: day });
  }

  send(res, 405, { error: "method" });
});
