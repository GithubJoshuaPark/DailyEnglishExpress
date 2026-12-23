import { execSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
//   - 루트 data/ · assets/(og-thumbnail.png 등) → closeBundle 플러그인이 dist/ 로 복사
//   - 루트 audio/flip-book.mp3 1개만 dist/audio/ 로 복사한다(책 넘김 효과음 · PR #32).
//     학습 MP3 934개는 Firebase Storage(daily-express/audio/**) 전용이고 dist/·Git 에 복사하지 않는다
//     (PR #33 에서 Git 추적도 해제 · .gitignore 대상 · Firebase Storage 객체는 그대로).
//   - Service Worker 캐시 버전은 빌드마다 dist/sw.js 의 CACHE_NAME 을
//     `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 주입한다.

const ROOT = dirname(fileURLToPath(import.meta.url));
const RUNTIME_DIRS = ['data', 'assets'] as const;
const FLIP_BOOK_AUDIO = 'flip-book.mp3';
const SW_PREFIX = 'daily-express-sw';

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

/** UTC 빌드 시각(YYYYMMDD-HHmmss) + git short SHA(실패 시 local) → 예: daily-express-sw-20261222-073015-a1b2c3d */
function swCacheVersion(): string {
  const iso = new Date().toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const stamp = `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  let sha = 'local';
  try {
    sha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() || 'local';
  } catch {
    /* git 이 없거나 저장소 밖이면 local */
  }
  return `${SW_PREFIX}-${stamp}-${sha}`;
}

/**
 * 빌드 산출물 dist/sw.js 의 `const CACHE_NAME = '...';` 한 줄을 자동 버전으로 치환한다.
 * public/sw.js 의 `daily-express-sw-dev` 는 개발/미빌드용 기본값이며 빌드 결과에는 남지 않는다.
 */
function swCacheVersionPlugin(): Plugin {
  return {
    name: 'daily-express-sw-cache-version',
    apply: 'build',
    closeBundle() {
      const swFile = resolve(ROOT, 'dist', 'sw.js');
      if (!existsSync(swFile)) return;
      const version = swCacheVersion();
      const before = readFileSync(swFile, 'utf8');
      const after = before.replace(
        /^const CACHE_NAME = '[^']*';/m,
        `const CACHE_NAME = '${version}';`
      );
      if (after === before) {
        throw new Error("[sw-cache-version] dist/sw.js 에서 const CACHE_NAME = '...'; 를 찾지 못했습니다.");
      }
      writeFileSync(swFile, after, 'utf8');
      console.log(`[sw-cache-version] dist/sw.js CACHE_NAME = '${version}'`);
    },
  };
}

/**
 * 빌드 산출물(dist/)에 런타임 정적 자산(data/ · assets/)을 원본 그대로 복사하고,
 * audio/ 에서는 책 넘김 효과음 flip-book.mp3 1개만 dist/audio/ 로 복사한다.
 * 학습 MP3 934개는 Firebase Storage 전용이므로 dist/ 에 넣지 않는다(Git 추적 해제 · PR #33).
 */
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
      const flipBookSrc = resolve(ROOT, 'audio', FLIP_BOOK_AUDIO);
      if (!existsSync(flipBookSrc)) {
        throw new Error(`[copy-runtime-assets] audio/${FLIP_BOOK_AUDIO} 원본을 찾지 못했습니다.`);
      }
      mkdirSync(resolve(outDir, 'audio'), { recursive: true });
      copyFileSync(flipBookSrc, resolve(outDir, 'audio', FLIP_BOOK_AUDIO));
      const mp3Count = countFiles(resolve(outDir, 'audio'), '.mp3');
      console.log(
        `[copy-runtime-assets] copied ${RUNTIME_DIRS.join('/')} + audio/${FLIP_BOOK_AUDIO} -> dist/ ` +
          `(dist/audio MP3 ${mp3Count}개 = ${FLIP_BOOK_AUDIO} 전용 · 학습 MP3는 Firebase Storage) · ` +
          `dist/data ${countFiles(resolve(outDir, 'data'))}개 · dist/assets ${countFiles(resolve(outDir, 'assets'))}개`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), swCacheVersionPlugin(), copyRuntimeAssetsPlugin()],
  base: '/DailyEnglishExpress/',
  build: {
    outDir: 'dist',
  },
});
