import type { I18nVars } from '../types/express';

/**
 * 카탈로그 첫 로딩 · 로드 실패 재시도 카드 (PR #27 · P0-3)
 *
 *  · `useDeckData` 가 캐시(IndexedDB)·Firestore·정적 JSON 모두에서 아직 항목을 얻지 못했을 때
 *    FlashCard 자리에 그리는 가벼운 상태 화면이다.
 *  · 로딩 중에는 스피너 + 안내, 실패 시에는 재시도 버튼(`#catalogRetryBtn`)을 보여 준다.
 *  · 항목이 0개인 상태에서 FlashCard 를 그리면 '준비 중' 빈 카드·잘못된 토스트가 나오므로
 *    App 이 이 컴포넌트로 분기한다.
 */

export interface CatalogStateCardProps {
  mode: 'loading' | 'error';
  t: (key: string, vars?: I18nVars) => string;
  onRetry: () => void;
}

export function CatalogStateCard({ mode, t, onRetry }: CatalogStateCardProps) {
  const loading = mode === 'loading';
  return (
    <div id="flashcardView">
      <main className="card-scene stagger-in" id="cardScene">
        <section
          className={`catalog-state-card${loading ? ' is-loading' : ' is-error'}`}
          id={loading ? 'catalogLoading' : 'catalogError'}
          role={loading ? 'status' : 'alert'}
          aria-live="polite"
        >
          {loading ? (
            <>
              <div className="catalog-state-spinner" aria-hidden="true" />
              <h2 className="catalog-state-title">{t('catalogLoadingTitle')}</h2>
            </>
          ) : (
            <>
              <div className="catalog-state-icon" aria-hidden="true">
                📡
              </div>
              <h2 className="catalog-state-title">{t('catalogErrorTitle')}</h2>
              <p className="catalog-state-desc">{t('catalogErrorDesc')}</p>
              <button
                type="button"
                className="btn-primary catalog-retry-btn"
                id="catalogRetryBtn"
                onClick={onRetry}
              >
                {t('catalogRetry')}
              </button>
            </>
          )}
        </section>
      </main>
    </div>
  );
}

export default CatalogStateCard;
