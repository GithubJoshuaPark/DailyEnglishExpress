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

export interface BrowseSearchOptions {
  query: string;
  allIndex: SearchEntry[];
  scope: BrowseScope;
  filter: BrowseFilter;
  likesOf: (deck: TrackId) => Set<string>;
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
  const q = (query || '').trim().toLowerCase().replace(/[’']/g, "'");
  const sourcePool = scope === 'all' ? allIndex : allIndex.filter((e) => e.deck === scope);
  const baseIndex =
    filter === 'liked' ? sourcePool.filter((entry) => likesOf(entry.deck).has(entry.id)) : sourcePool;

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
          (rawTok !== tok && entry.fullCorpus.includes(rawTok))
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
