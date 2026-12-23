/**
 * 공유/복사/학습 피드백 토스트 — 라이브 `#shareToast` (`showShareToast` · `showToast`) 이식.
 * PR #24 — 《세 줄 일기》 `.tld-toast`의 유리 알약 스타일을 차용하고 `info · success · warning · error` 톤을 지원한다.
 *
 *  · 기존 `#shareToast` ID · `role="status" aria-live="polite"` · `.show` 클래스 · 2.6초 표시 타이머(App) 는 100% 그대로다.
 *  · 톤은 `data-type`(기본 `'info'`)으로 전달되며, 스타일은 `src/styles/daily-express.css` 의 `.share-toast[data-type="…"]`.
 */
export type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface ShareToastProps {
  message: string;
  show: boolean;
  /** 유리 알약 톤 — 기본 `'info'` (기존 단일 인자 호출과 100% 호환) */
  type?: ToastType;
}

export function ShareToast({ message, show, type = 'info' }: ShareToastProps) {
  return (
    <div
      className={`share-toast share-toast-${type}${show ? ' show' : ''}`}
      id="shareToast"
      role="status"
      aria-live="polite"
      data-type={type}
    >
      {message}
    </div>
  );
}
