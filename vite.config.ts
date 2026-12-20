import { cpSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// Step 4 — Vite + React + TypeScript 전환 (엔트리 index.vite.html).
// 라이브 GitHub Pages 앱(index.html · css/ · js/ · assets/ · audio/ · data/ · sw.js)은 Step 5까지 그대로 보존한다.
// Step 4에서 추가한 것: 빌드 후 루트 audio/(890 MP3) · data/ · assets/ 를 dist/ 로 복사하는 closeBundle 플러그인.
// PWA 아이콘 · manifest · assets/splash/(12종) 는 public/ 에 두어 Vite 가 dist/ 로 복사한다.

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
    rollupOptions: {
      input: 'index.vite.html',
    },
  },
});
