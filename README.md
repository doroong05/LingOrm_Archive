# LingOrm Archive - Vercel 배포

폴더 구성: api(서버 기능) / public(화면) / scripts(빌드) / package.json / vercel.json

환경변수 (Vercel → Settings → Environment Variables)
- ADMIN_PASSWORD   : 관리자 비밀번호 (새로 정하기)
- YOUTUBE_API_KEY  : 새로 발급한 키 (선택)
- Upstash Redis 연결 시 KV_REST_API_URL, KV_REST_API_TOKEN 이 자동으로 들어갑니다.

관리자: 사이트에서 키보드 `1` → 비밀번호 → 영상 추가/삭제/카테고리 수정이 서버에 자동 저장됩니다.
