// 배포할 때 Tailwind CSS와 아이콘 라이브러리를 미리 만들어 둡니다.
// 어느 단계가 실패해도 배포는 계속되고, 사이트는 CDN으로 자동 대체되어 정상 동작합니다.
import { writeFileSync, mkdtempSync, existsSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

try {
  const dir = mkdtempSync(join(tmpdir(), "tw-"));
  const input = join(dir, "in.css");
  const config = join(dir, "tailwind.config.cjs");
  writeFileSync(input, "@tailwind base;\n@tailwind components;\n@tailwind utilities;\n");
  writeFileSync(config, `module.exports = {
    content: [${JSON.stringify(resolve("public/index.html"))}],
    darkMode: "class",
    theme: { extend: { colors: { twitter: "#1D9BF0" } } },
  };`);
  execFileSync(process.execPath, ["node_modules/tailwindcss/lib/cli.js", "-c", config, "-i", input, "-o", "public/tw.css", "--minify"], { stdio: "inherit" });
  console.log("tw.css built");
} catch (e) {
  console.log("tailwind build skipped - CDN fallback will be used");
}

try {
  const base = "node_modules/lucide/dist/umd/";
  const src = ["lucide.min.js", "lucide.js"].map((f) => base + f).find(existsSync);
  if (src) { copyFileSync(src, "public/lucide.min.js"); console.log("lucide copied"); }
  else console.log("lucide not found - CDN fallback will be used");
} catch (e) {
  console.log("lucide copy skipped");
}
