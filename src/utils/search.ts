import type { ExpressionItem, TrackId, UiLang } from '../types/express';
import { DECK_META } from '../config/decks';
import { getItemId } from './deckHelpers';

/**
 * 찾아보기 검색 — 라이브 `js/daily-express-app.js` 의
 * `getKoreanChosung` · `isChosungQuery` · `stripKoSuffix` · `stripEnStem` · `tokenizeText` ·
 * `buildIndexForDeck` · `renderBrowseInto` 점수 계산을 그대로 이식했다.
 */

const CHOSUNG_LIST = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
];

/**
 * PR #64 — 병음 성조(발음기호) 제거 헬퍼.
 * NFD 로 분해한 뒤 결합 발음기호(`[\u0300-\u036f]`)를 지우고 다시 NFC 로 합친다.
 * 마지막 NFC 는 한글 음절(NFD 에서 자모로 풀림)을 원래 음절로 되돌려 한국어 매칭을 그대로 유지하기 위함이다.
 * 예: `jiā yóu` → `jia you`, `lǐ miàn` → `li mian`, `nǐ hǎo` → `ni hao`.
 */
export function stripDiacritics(str: string | undefined | null): string {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
}

/** PR #64 — 병음 문자열의 성조 제거 버전(공백 유지 토큰 + 공백 제거 압축 토큰). 예: `jia you` / `jiayou` */
function toneFreePinyinTokens(str: string | undefined | null): string[] {
  const stripped = stripDiacritics(str).toLowerCase();
  if (!stripped.trim()) return [];
  const compact = stripped.replace(/\s+/g, '');
  return [...tokenizeText(stripped), ...(compact && compact !== stripped ? [compact] : [])];
}

export function getKoreanChosung(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      out += CHOSUNG_LIST[Math.floor((code - 0xac00) / 588)];
    } else if (/[ㄱ-ㅎ]/.test(str[i])) {
      out += str[i];
    }
  }
  return out;
}

export function isChosungQuery(q: string): boolean {
  return /^[ㄱ-ㅎ]+$/.test(q);
}

export function stripKoSuffix(tok: string): string {
  const m = tok.match(
    /^([가-힣]{1,}?)(?:은|는|이|가|을|를|에|에서|으로|로|와|과|도|만|까지|부터|처럼|하다|한다|했다|해요|어요|아요|입니다|습니다|니다|다|요|고|며|서)$/,
  );
  return m && m[1].length >= 1 ? m[1] : '';
}

export function stripEnStem(tok: string): string {
  if (tok.length <= 4) return '';
  if (tok.endsWith('ing')) return tok.slice(0, -3);
  if (tok.endsWith('ied')) return tok.slice(0, -3) + 'y';
  if (tok.endsWith('ed')) return tok.slice(0, -2);
  if (tok.endsWith('es')) return tok.slice(0, -2);
  if (tok.endsWith('s') && !tok.endsWith('ss')) return tok.slice(0, -1);
  return '';
}

export function tokenizeText(str: string | undefined | null): string[] {
  const base = String(str || '')
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[“”".,!?;:()\-—/·（）「」『』【】、。・〜！？\[\]]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const expanded: string[] = [];
  for (let i = 0; i < base.length; i++) {
    const tok = base[i];
    expanded.push(tok);
    const koRoot = stripKoSuffix(tok);
    if (koRoot && koRoot !== tok) expanded.push(koRoot);
    const enRoot = stripEnStem(tok);
    if (enRoot && enRoot !== tok) expanded.push(enRoot);
    if (tok.length >= 2 && /[\u3040-\u30ff\u4e00-\u9faf가-힣]/.test(tok)) {
      for (let j = 0; j < tok.length - 1; j++) {
        expanded.push(tok.slice(j, j + 2));
      }
    }
  }
  return expanded;
}

export interface SearchEntry {
  deck: TrackId;
  deckFlag: string;
  idx: number;
  id: string;
  item: ExpressionItem;
  exprLower: string;
  koLower: string;
  kwLower: string;
  chosung: string;
  tokens: string[];
  fullCorpus: string;
}

export function buildIndexForDeck(deck: TrackId, items: ExpressionItem[] | undefined | null): SearchEntry[] {
  const flag = DECK_META[deck].flag;
  return (items || []).map((item, idx) => {
    const kwRaw = item.keywords || '';
    const kw = Array.isArray(kwRaw) ? kwRaw.join(' ') : String(kwRaw || '');
    const tokens = Array.from(
      new Set([
        ...tokenizeText(item.e),
        ...tokenizeText(item.r),
        ...tokenizeText(item.m),
        ...tokenizeText(item.k),
        ...tokenizeText(item.w),
        ...tokenizeText(item.x),
        // PR #64 — 예문 병음(item.xr) · 예문 한국어 해석(item.xk) 검색 보강
        ...tokenizeText(item.xr),
        ...tokenizeText(item.xk),
        // PR #64 — 성조 무시 병음 검색: 표현 읽기(item.r) · 예문 병음(item.xr)의 성조 제거 + 공백 제거 토큰
        ...toneFreePinyinTokens(item.r),
        ...toneFreePinyinTokens(item.xr),
        ...tokenizeText(kw),
      ]),
    );
    const koChosung = [getKoreanChosung(item.k || ''), getKoreanChosung(kw)].filter(Boolean).join(' ');
    return {
      deck,
      deckFlag: flag,
      idx,
      id: getItemId(item, idx),
      item,
      exprLower: (item.e || '').toLowerCase().replace(/[’']/g, "'"),
      koLower: (item.k || '').toLowerCase(),
      kwLower: kw.toLowerCase(),
      chosung: koChosung,
      tokens,
      fullCorpus: tokens.join(' '),
    };
  });
}

export interface BrowseResult {
  deck: TrackId;
  deckFlag: string;
  idx: number;
  id: string;
  item: ExpressionItem;
  score?: number;
}

export type BrowseScope = 'all' | TrackId;
export type BrowseFilter = 'all' | 'liked';

/** 덱별 좋아요 집합 — 찾아보기 라벨 숫자 · 좋아요 필터 · 하트 표시가 공유하는 단일 입력(P1-4). */
export type LikesByDeck = Record<TrackId, ReadonlySet<string>>;
/** 덱 → 좋아요 집합 조회 함수. 없는 덱은 빈 집합을 돌려준다. */
export type LikesLookup = (deck: TrackId) => ReadonlySet<string>;

const EMPTY_LIKES: ReadonlySet<string> = new Set<string>();

/** P1-4 — 덱별 좋아요 맵에서 단일 조회 헬퍼를 만든다. 라벨·필터·하트 표시가 모두 이 헬퍼를 쓴다. */
export function createLikesLookup(likesByDeck: Partial<LikesByDeck> | null | undefined): LikesLookup {
  return (deck: TrackId) => likesByDeck?.[deck] ?? EMPTY_LIKES;
}

/** P1-4 — scope(`all` | `en` | `ja` | `zh`) 안에서 '좋아요'인 검색 항목만 고른다.
 *  `❤️ 좋아요 (N)` 버튼 라벨 숫자와 좋아요 필터 결과가 항상 같은 scope · 같은 좋아요 집합을
 *  참조하도록 이 헬퍼 하나를 공유한다. */
export function likedEntriesInScope(
  allIndex: SearchEntry[],
  scope: BrowseScope,
  likesOf: LikesLookup,
): SearchEntry[] {
  const pool = scope === 'all' ? allIndex : allIndex.filter((entry) => entry.deck === scope);
  return pool.filter((entry) => likesOf(entry.deck).has(entry.id));
}

/** P1-4 — `❤️ 좋아요 (N)` 라벨 숫자 = 좋아요 필터 결과(`likedEntriesInScope`)의 개수. */
export function countLikedInScope(allIndex: SearchEntry[], scope: BrowseScope, likesOf: LikesLookup): number {
  return likedEntriesInScope(allIndex, scope, likesOf).length;
}

export interface BrowseSearchOptions {
  query: string;
  allIndex: SearchEntry[];
  scope: BrowseScope;
  filter: BrowseFilter;
  likesOf: LikesLookup;
  lang: UiLang;
  emptyListText: string;
  noLikedResultsText: string;
  noResultsText: string;
}

export interface BrowseSearchResult {
  countText: string;
  results: BrowseResult[];
  /** 결과는 없지만 표시할 빈 상태 메시지(이미 t() 로 번역됨). null 이면 목록을 렌더한다. */
  emptyMessage: string | null;
}

export function runBrowseSearch(opts: BrowseSearchOptions): BrowseSearchResult {
  const { query, allIndex, scope, filter, likesOf, lang } = opts;
  // PR #64 — 대소문자·성조 무관 매칭: 쿼리에도 성조 제거를 적용한다(인덱스의 성조 제거 토큰과 짝).
  const q = stripDiacritics((query || '').trim().toLowerCase().replace(/[’']/g, "'"));
  const sourcePool = scope === 'all' ? allIndex : allIndex.filter((e) => e.deck === scope);
  /* P1-4 — 좋아요 필터도 라벨 숫자와 같은 헬퍼(likedEntriesInScope)로 같은 집합을 쓴다. */
  const baseIndex = filter === 'liked' ? likedEntriesInScope(allIndex, scope, likesOf) : sourcePool;

  let itemsToRender: BrowseResult[] = [];
  let countText = '';

  if (!q) {
    countText =
      lang === 'en'
        ? `${filter === 'liked' ? 'Favorites' : 'All'} ${baseIndex.length} expression${baseIndex.length === 1 ? '' : 's'}`
        : filter === 'liked'
          ? `❤️ 좋아요 ${baseIndex.length}개 · Favorites`
          : `전체 ${baseIndex.length}개 · All ${baseIndex.length} expressions`;
    itemsToRender = baseIndex.map((entry) => ({
      deck: entry.deck,
      deckFlag: entry.deckFlag,
      idx: entry.idx,
      id: entry.id,
      item: entry.item,
    }));
  } else {
    const rawTokens = q.split(/\s+/).filter(Boolean);
    const qTokens = rawTokens.map((tok) => {
      const koR = stripKoSuffix(tok);
      const enR = stripEnStem(tok);
      return koR || enR || tok;
    });
    // PR #64 — `jia you` 처럼 띄어 쓴 쿼리는 인덱스의 공백 제거 토큰(`jiayou`)과도 비교한다.
    const compactQtokens = qTokens.map((tok) => stripDiacritics(tok));
    const compactQ = q.replace(/\s+/g, '');
    const scored: BrowseResult[] = [];
    for (let i = 0; i < baseIndex.length; i++) {
      const entry = baseIndex[i];
      const allMatch = qTokens.every((tok, tIdx) => {
        const rawTok = rawTokens[tIdx];
        if (isChosungQuery(rawTok)) {
          return entry.chosung.includes(rawTok);
        }
        return (
          entry.tokens.some((t) => t.includes(tok)) ||
          entry.fullCorpus.includes(tok) ||
          (rawTok !== tok && entry.fullCorpus.includes(rawTok)) ||
          entry.tokens.some((t) => t.includes(compactQtokens[tIdx])) ||
          entry.fullCorpus.includes(compactQ)
        );
      });
      if (allMatch) {
        let score = 0;
        if (entry.exprLower.startsWith(q)) score += 40;
        else if (entry.exprLower.includes(q)) score += 30;
        if (entry.koLower.includes(q)) score += 25;
        if (entry.kwLower.includes(q)) score += 20;
        qTokens.forEach((tok, tIdx) => {
          const rawTok = rawTokens[tIdx];
          if (isChosungQuery(rawTok) && entry.chosung.includes(rawTok)) score += 18;
          else if (entry.tokens.some((t) => t === tok)) score += 15;
          else if (entry.tokens.some((t) => t.startsWith(tok))) score += 10;
        });
        score += 5;
        scored.push({
          deck: entry.deck,
          deckFlag: entry.deckFlag,
          idx: entry.idx,
          id: entry.id,
          item: entry.item,
          score,
        });
      }
    }
    scored.sort((a, b) => (b.score || 0) - (a.score || 0));
    itemsToRender = scored;

    countText =
      lang === 'en'
        ? `${itemsToRender.length} expression${itemsToRender.length === 1 ? '' : 's'} found`
        : `검색 결과 ${itemsToRender.length}개 · ${itemsToRender.length} found`;
  }

  if (!baseIndex.length && !allIndex.length) {
    return { countText, results: [], emptyMessage: opts.emptyListText };
  }
  if (itemsToRender.length === 0) {
    const msg =
      filter === 'liked' && !q ? opts.noLikedResultsText : opts.noResultsText;
    return { countText, results: [], emptyMessage: msg };
  }
  return { countText, results: itemsToRender, emptyMessage: null };
}
