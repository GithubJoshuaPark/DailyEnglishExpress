/**
 * 클립보드 복사 유틸 — 라이브 `js/daily-express-app.js` `copyTextSafe()` 와 동일.
 * 1) navigator.clipboard.writeText → 2) textarea + execCommand('copy') 폴백.
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* 권한·비보안 컨텍스트 → 폴백 */
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
