/**
 * 공유/복사/토스트 — 라이브 `#shareToast` (`showShareToast` · `showToast`) 이식.
 * 2.6초 동안 `.show` 클래스로 표시한다(타이머는 App 이 관리).
 */
export interface ShareToastProps {
  message: string;
  show: boolean;
}

export function ShareToast({ message, show }: ShareToastProps) {
  return (
    <div className={`share-toast${show ? ' show' : ''}`} id="shareToast" role="status" aria-live="polite">
      {message}
    </div>
  );
}
