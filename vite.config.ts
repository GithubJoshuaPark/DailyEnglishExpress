import { cpSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Step 5(2026-12-20) — React 19 + Vite 6 + TypeScript 5.7 라이브 전환 완료.
// 엔트리는 루트 `index.html` 하나다(Vite 기본 입력). GitHub Pages 는 `main` 푸시 시
// `.github/workflows/deploy-pages.yml` 이 `npm ci` → `npm run typecheck` → `npm run build` 로 만든
// `dist/` 아티팩트를 배포한다.
//
// 빌드 후 실행에 필요한 정적 자산:
//   - public/  (아이콘 · manifest.webmanifest · sw.js · assets/splash/) → Vite 가 dist/ 루트로 복사
//   - 루트 audio/(890 MP3) · data/ · assets/(og-thumbnail.png 등) → closeBundle 플러그인이 dist/ 로 복사
//     (audio/ 890개 MP3 를 git에 중복 커밋하지 않기 위해 루트 원본을 그대로 쓴다.)

const ROOT = dirname(fileURLToPath(import.meta.url));
const RUNTIME_DIRS = ['audio', 'data', 'assets'] as const;

function countFiles(dir: string, ext?: string): number {
  if (!existsSync(dir)) return 0;
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) count += countFiles(full, ext);
    else if (!ext || entry.name.endsWith(ext)) count += 1;
  }
  return count;
}

/** 빌드 산출물(dist/)에 런타임 정적 자산(audio/ · data/ · assets/)을 원본 그대로 복사한다. */
function copyRuntimeAssetsPlugin(): Plugin {
  return {
    name: 'daily-express-copy-runtime-assets',
    apply: 'build',
    closeBundle() {
      const outDir = resolve(ROOT, 'dist');
      for (const dir of RUNTIME_DIRS) {
        const src = resolve(ROOT, dir);
        if (!existsSync(src)) continue;
        cpSync(src, resolve(outDir, dir), { recursive: true });
      }
      const mp3Count = countFiles(resolve(outDir, 'audio'), '.mp3');
      console.log(
        `[copy-runtime-assets] copied ${RUNTIME_DIRS.join('/')} -> dist/ ` +
          `(dist/audio MP3 ${mp3Count}개 · dist/data ${countFiles(resolve(outDir, 'data'))}개 · ` +
          `dist/assets ${countFiles(resolve(outDir, 'assets'))}개)`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), copyRuntimeAssetsPlugin()],
  base: '/DailyEnglishExpress/',
  build: {
    outDir: 'dist',
  },
});
