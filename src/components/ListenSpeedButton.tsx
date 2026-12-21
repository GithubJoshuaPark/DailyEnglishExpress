import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from 'react';
import type { UseAudioPlayerResult } from '../hooks/useAudioPlayer';
import {
  LISTEN_SPEED_OPTIONS,
  type AudioKind,
  type ExpressionItem,
  type I18nVars,
  type ListenPlaybackSpeed,
  type UiLang,
} from '../types/express';

/**
 * 듣기 속도 선택 버튼 — 《Daily Bible Touch 60》 `ListenVerse` 패턴 이식 (2026-12-21 PR #10)
 *
 *  동작:
 *   - 이 버튼이 재생 중이 아니면(idle·error·다른 버튼 재생 중) 탭 → 버튼 위쪽에 둥근 유리 알약
 *     팝오버(`role="group"`, `x0.7 · x1.0 · x1.2`)를 연다. 한 번에 하나의 팝오버만 열리도록
 *     열림 상태(`open` · `onOpenChange`)는 부모 FlashCard 가 관리한다.
 *   - 이 버튼이 재생 중(`playing` 또는 `tts`, 로딩 포함 `audio.isActive`)이면 다시 탭 → 팝오버를
 *     열지 않고 즉시 `audio.stop()`.
 *   - 속도 옵션 탭 → 팝오버를 닫고 즉시 `audio.play(item, kind, speed)` (선택한 배속으로 재생).
 *   - 재생 중이고 `playbackSpeed !== 1` 이면 `x0.7` / `x1.2` 배지(`.listen-speed-badge`)를
 *     라벨 옆(`front` · `ex`) 또는 버튼 모서리(`dock`, 레이아웃 밀림 없음)에 표시한다.
 *   - 모든 버튼·팝오버에 `no-flip` + `stopPropagation()` 을 적용해 카드 뒤집힘을 막는다.
 */

export type ListenSpeedAnchor = 'front' | 'ex' | 'dock';

export interface ListenSpeedButtonProps {
  /** 팝오버 정렬·배지 위치 변형 — `front`(앞면 듣기) · `ex`(뒷면 예문 듣기) · `dock`(하단 독) */
  anchor: ListenSpeedAnchor;
  id?: string;
  /** 트리거 버튼에 붙는 기존 클래스 (`btn-listen no-flip` · `btn-dock-sub`) — `speaking` 은 여기서 붙인다 */
  className: string;
  ariaLabel: string;
  title?: string;
  disabled?: boolean;
  style?: CSSProperties;
  /** 트리거 버튼 안의 아이콘·라벨 (배지는 컴포넌트가 붙인다) */
  children: ReactNode;
  item: ExpressionItem | null;
  kind: AudioKind;
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  audio: UseAudioPlayerResult;
  /** 이 버튼의 팝오버가 열려 있는지 (부모가 단일 열림 상태를 관리) */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ListenSpeedButton({
  anchor,
  id,
  className,
  ariaLabel,
  title,
  disabled,
  style,
  children,
  item,
  kind,
  lang,
  t,
  audio,
  open,
  onOpenChange,
}: ListenSpeedButtonProps) {
  const active = item ? audio.isActive(item, kind) : false;
  const speed = audio.playbackSpeed;
  const showBadge = active && speed !== 1;
  const badgeText = `x${speed}`;
  const popoverOpen = open && !active && !disabled && item !== null;
  const isDock = anchor === 'dock';

  const handleTriggerClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!item || disabled) return;
    /* 재생 중(playing/tts/loading)이면 팝오버 없이 즉시 정지 */
    if (active) {
      onOpenChange(false);
      audio.stop();
      return;
    }
    onOpenChange(!open);
  };

  const handleSelectSpeed = (
    e: ReactMouseEvent<HTMLButtonElement>,
    nextSpeed: ListenPlaybackSpeed,
  ) => {
    e.stopPropagation();
    if (!item) return;
    onOpenChange(false);
    void audio.play(item, kind, nextSpeed);
  };

  return (
    <span
      className={`listen-speed-anchor listen-speed-anchor--${anchor}`}
      data-anchor={anchor}
      data-lang={lang}
    >
      <button
        type="button"
        id={id}
        className={`${className}${active ? ' speaking' : ''}`}
        aria-label={ariaLabel}
        aria-haspopup="true"
        aria-expanded={popoverOpen}
        title={title}
        disabled={disabled}
        style={style}
        onClick={handleTriggerClick}
      >
        {children}
        {showBadge && !isDock ? (
          <span className="listen-speed-badge" aria-hidden="true">
            {badgeText}
          </span>
        ) : null}
      </button>
      {showBadge && isDock ? (
        <span className="listen-speed-badge listen-speed-badge--corner" aria-hidden="true">
          {badgeText}
        </span>
      ) : null}
      {popoverOpen ? (
        <span
          className={`listen-speed-popover no-flip${
            anchor === 'ex' ? ' listen-speed-popover--end' : ''
          }`}
          role="group"
          aria-label={t('listenSpeedGroup')}
          data-font-scale-lock="true"
        >
          {LISTEN_SPEED_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`listen-speed-opt no-flip${
                option.value === 1 ? ' is-default' : ''
              }`}
              data-speed={option.value}
              data-font-scale-lock="true"
              aria-label={`${option.label} ${t('dockListen')}`}
              aria-pressed={speed === option.value}
              onClick={(e) => handleSelectSpeed(e, option.value)}
            >
              {option.label}
            </button>
          ))}
        </span>
      ) : null}
    </span>
  );
}
