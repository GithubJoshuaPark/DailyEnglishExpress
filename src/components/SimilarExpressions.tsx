import { useMemo } from 'react';
import { DECK_META, normalizeTrackId } from '../config/decks';
import type { ExpressionItem, TrackId, UiLang } from '../types/express';
import { normalizeCosSimilarity } from '../utils/similarityHelpers';
import { WheelPicker } from './WheelPicker';
import type { WheelRow } from './WheelPicker';

/**
 * 비슷한 표현(SIMILAR) — PR #58 에서 `FlashCard` 뒷면(`.face-back` 안 `.similar-box`)에서 분리한 독립 컴포넌트.
 *
 *  · 3D 플립 카드 바깥, 카드 바로 아래(하단 컨트롤 바 위) `#similarExpressions` 슬롯에 렌더된다.
 *  · 카드가 앞면이든 뒷면이든 항상 같은 자리에 보이고, 뒷면(`#backScroll`)은 예문·문법·한자 공간을 온전히 쓴다.
 *  · `cosSimilarity` 최대 10개(객체·압축 배열 포맷 모두 `normalizeCosSimilarity()` 로 통일 · PR #47)를
 *    iOS 휠 피커(`WheelPicker`)로 보여 주고, 항목을 누르면 `onJump(trackId, itemId)` 로 해당 표현으로 점프한다.
 *  · 매칭되는 항목이 하나도 없으면 렌더하지 않는다(빈 패널·빈 여백 0).
 */

export interface SimilarExpressionsProps {
  /** UI 언어 — 패널 제목(ko/en/ja) */
  lang: UiLang;
  /** 현재 카드 항목 */
  item: ExpressionItem | null;
  /** 점프 대상 조회용 전체 카탈로그(3트랙 통합) */
  allItems: ExpressionItem[];
  /** 항목 클릭 → 해당 표현/트랙으로 점프 */
  onJump: (trackId: TrackId, itemId: string) => void;
}

function similarLabel(lang: UiLang): string {
  if (lang === 'en') return '✨ Similar Expressions';
  if (lang === 'ja') return '✨ 似た表現 · Similar';
  return '✨ 비슷한 표현 · Similar';
}

export function SimilarExpressions({ lang, item, allItems, onJump }: SimilarExpressionsProps) {
  const similarRows = useMemo<WheelRow<{ trackId: TrackId; itemId: string }>[]>(() => {
    if (!item) return [];
    const rows: WheelRow<{ trackId: TrackId; itemId: string }>[] = [];
    normalizeCosSimilarity(item.cosSimilarity).slice(0, 10).forEach((sim) => {
      const tId: TrackId = sim.trackId;
      const target = allItems.find(
        (it) => normalizeTrackId(it.trackId) === tId && String(it.id) === String(sim.id),
      );
      if (!target) return;
      /* 유사 항목 깃발은 DECK_META[tId].flag (🇺🇸/🇯🇵/🇨🇳) — PR #48 */
      const flag = DECK_META[tId].flag;
      const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
      rows.push({
        key: `${tId}:${target.id}`,
        flag,
        label: target.e,
        pct,
        data: { trackId: tId, itemId: String(target.id) },
      });
    });
    return rows;
  }, [item, allItems]);

  if (similarRows.length === 0) return null;

  return (
    <section
      className="similar-panel no-flip"
      id="similarExpressions"
      aria-labelledby="backSimilarLabel"
    >
      <div className="sub-heading" id="backSimilarLabel">
        {similarLabel(lang)}
      </div>
      <div className="similar-chips" id="backSimilarChips">
        <WheelPicker
          rows={similarRows}
          onSelect={(row) => onJump(row.data.trackId, row.data.itemId)}
        />
      </div>
    </section>
  );
}
