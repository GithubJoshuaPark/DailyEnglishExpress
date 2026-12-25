/**
 * Daily Express — cosSimilarity 양방향 파서 (PR #47)
 *
 * `data/expressions.json` / Firestore 의 `cosSimilarity` 는 두 포맷이 공존한다:
 *   1) 기존 객체 포맷 (N < 2,000):  `{ "key": "en:02", "trackId": "en", "id": "02", "score": 0.1913 }`
 *   2) 압축 배열 포맷 (N >= 2,000 자동 전환): `["en:02", 0.1913]`
 *
 * 앱의 참조처(FlashCard · KnowledgeMap3D · KnowledgeMapNN)는 직접 필드를 읽지 않고
 * `normalizeCosSimilarity()` 만 사용해 두 포맷을 같은 모양으로 받는다.
 * 잘못되거나 빈 항목은 예외 없이 건너뛴다.
 */

import type { CosSimilarityEntry, TrackId } from '../types/express';

/** 정규화된 유사 표현 1건 — 객체·압축 배열 어느 포맷이든 이 모양으로 통일된다. */
export interface NormalizedSimEntry {
  /** `{trackId}:{id}` */
  key: string;
  trackId: TrackId;
  id: string;
  /** 0..1 교차 언어 TF-IDF 코사인 유사도 */
  score: number;
}

function isTrackId(value: unknown): value is TrackId {
  return value === 'en' || value === 'ja';
}

/** `"en:02"` → `{ trackId: 'en', id: '02' }` (형식이 어긋나면 null) */
function parseKey(key: string): { trackId: TrackId; id: string } | null {
  const sep = key.indexOf(':');
  if (sep <= 0 || sep >= key.length - 1) return null;
  const track = key.slice(0, sep).trim();
  const id = key.slice(sep + 1).trim();
  if (!isTrackId(track) || !id) return null;
  return { trackId: track, id };
}

function toScore(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return value;
}

/**
 * `cosSimilarity` 원본(unknown)을 `NormalizedSimEntry[]` 로 정규화한다.
 *  - 객체 포맷 `{ key, trackId, id, score }` 과 압축 배열 포맷 `["en:02", 0.1913]` 을 모두 인식한다.
 *  - 섞여 있어도 순서를 그대로 유지하며 각각 정규화한다.
 *  - 배열이 아니거나 필드가 깨진 항목은 예외 없이 건너뛴다.
 */
export function normalizeCosSimilarity(raw: unknown): NormalizedSimEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: NormalizedSimEntry[] = [];
  for (const entry of raw) {
    if (Array.isArray(entry)) {
      // 압축 배열 포맷: ["track:id", score]
      if (entry.length < 2) continue;
      const [rawKey, rawScore] = entry;
      if (typeof rawKey !== 'string') continue;
      const score = toScore(rawScore);
      if (score === null) continue;
      const key = rawKey.trim();
      const parsed = parseKey(key);
      if (!parsed) continue;
      out.push({ key, trackId: parsed.trackId, id: parsed.id, score });
      continue;
    }
    if (entry && typeof entry === 'object') {
      // 기존 객체 포맷: { key, trackId, id, score }
      const obj = entry as Record<string, unknown>;
      const score = toScore(obj.score);
      if (score === null) continue;
      const key = typeof obj.key === 'string' ? obj.key.trim() : '';
      if (!key) continue;
      const parsed = parseKey(key);
      if (!parsed) continue;
      // trackId·id 는 선택(빠지면 key 에서 복원) — 있으면 key 와 서로 맞아야 한다. 어긋나면 깨진 항목.
      if (obj.trackId !== undefined && obj.trackId !== parsed.trackId) continue;
      if (obj.id !== undefined) {
        if (typeof obj.id === 'string') {
          if (obj.id.trim() && obj.id.trim() !== parsed.id) continue;
        } else if (typeof obj.id === 'number' && Number.isFinite(obj.id)) {
          if (String(obj.id) !== parsed.id && Number(parsed.id) !== obj.id) continue;
        } else {
          continue;
        }
      }
      out.push({ key, trackId: parsed.trackId, id: parsed.id, score });
    }
    // 그 밖의 값(문자열·숫자·null 등)은 조용히 건너뛴다.
  }
  return out;
}

/** 타입 유니언(`CosSimilarityEntry[]`)을 정규화 목록으로 받는 편의 함수가 필요할 때 재노출한다. */
export type { CosSimilarityEntry };
