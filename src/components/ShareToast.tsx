import { useLayoutEffect, useRef } from 'react';

/**
 * 공유/복사/학습 피드백 토스트 — 라이브 `#shareToast` (`showShareToast` · `showToast`) 이식.
 * PR #24 — 《세 줄 일기》 `.tld-toast`의 유리 알약 스타일을 차용하고 `info · success · warning · error` 톤을 지원한다.
 * PR #25 — 노출 위치를 "카드 헤더 바로 아래 가운데"로 옮기고, 두 번째 줄(`sub`)을 지원하는 2줄 유리 카드 모양을 더한다.
 *
 *  · 기존 `#shareToast` ID · `role="status" aria-live="polite"` · `.show` 클래스 · 2.6초 표시 타이머(App) 는 100% 그대로다.
 *  · 톤은 `data-type`(기본 `'info'`)으로 전달되며, 스타일은 `src/styles/daily-express.css` 의 `.share-toast[data-type="…"]`.
 *  · 위치: 카드(`#cardFlipper`) 상단을 실측해 `top = 카드 top + 헤더 밴드 36px + 간격 12px` 로 맞춘다(390×844 → 98px).
 *    카드가 화면에 없으면 CSS 기본값(98px)을 쓴다.
 */
export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ShareToastProps {
  message: string;
  show: boolean;
  /** 유리 알약 톤 — 기본 `'info'` (기존 단일 인자 호출과 100% 호환) */
  type?: ToastType;
  /** 두 번째 줄(서브 문구) — 있으면 2줄 유리 카드(20px 라운드 · 작은 서브톤)로 표시한다. */
  sub?: string;
  /** PR #31 — 긴 안내 문구를 말줄임 없이 줄바꿈해 전체를 보여준다(둥근 카드 · 최대 calc(100vw - 32px)). */
  wrap?: boolean;
}

/** 카드 상단 헤더 밴드 높이(px) — `.face::before { height: 36px }` */
const CARD_HEADER_BAND = 36;
/** 카드 헤더 하단과 토스트 상단 사이 간격(px) */
const HEADER_GAP = 12;

export function ShareToast({ message, show, type = 'info', sub, wrap }: ShareToastProps) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!show) return;
    const el = ref.current;
    if (!el) return;
    const card = document.querySelector<HTMLElement>('#cardFlipper');
    if (!card) return;
    const r = card.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    el.style.top = `${Math.round(r.top + CARD_HEADER_BAND + HEADER_GAP)}px`;
  }, [show]);

  const hasSub = Boolean(sub && sub.trim());
  const wrapped = Boolean(wrap) && !hasSub;

  return (
    <div
      ref={ref}
      className={`share-toast share-toast-${type}${show ? ' show' : ''}${hasSub ? ' share-toast-two-line' : ''}${wrapped ? ' share-toast-wrap' : ''}`}
      id="shareToast"
      role="status"
      aria-live="polite"
      data-type={type}
    >
      <span className="share-toast-line">{message}</span>
      {hasSub ? <span className="share-toast-sub">{sub}</span> : null}
    </div>
  );
}
