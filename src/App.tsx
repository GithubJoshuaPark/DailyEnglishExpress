import { useEffect, useState } from 'react';
import { DECK_META } from './config/decks';
import {
  LANG_META,
  useAudioPlayer,
  useDeckData,
  useLangCycle,
  useProgress,
  useRtdbI18n,
  useTheme,
} from './hooks';
import type { ExpressionItem, UiLang } from './types/express';

/**
 * Daily Express — Step 2 (2026-12-20)
 *
 *  핵심 훅 6종(useTheme · useLangCycle · useRtdbI18n · useDeckData · useAudioPlayer · useProgress)을
 *  모두 실제로 연결한 390px 우선 확인용 셸이다. 라이브 앱(index.html · css/ · js/)은 Step 5까지 그대로 보존한다.
 *  화면 구성: 테마 토글 · 한/En/日 순환 · EN/JA 트랙 전환 · 덱 건수 · 첫 표현 미리보기(앞/뒤) ·
 *            듣기(MP3 → TTS 폴백) · 좋아요/알아요/본 기록/학습 통계.
 */

function flipLabel(lang: UiLang, flipped: boolean): string {
  if (flipped) {
    if (lang === 'en') return '← Back';
    if (lang === 'ja') return '← 戻る';
    return '← 뒤로';
  }
  if (lang === 'en') return '👀 Meaning';
  if (lang === 'ja') return '👀 意味を見る';
  return '👀 뜻 보기';
}

function deckLabel(lang: UiLang, deck: 'en' | 'ja'): string {
  const meta = DECK_META[deck];
  return lang === 'ko' ? meta.fullNameKo : meta.fullNameEn;
}

function audioButtonLabel(item: ExpressionItem, kind: 'e' | 'ex', active: boolean, listen: string): string {
  const base = kind === 'e' ? item.e : item.x;
  const short = base.length > 22 ? `${base.slice(0, 22)}…` : base;
  return `${active ? '⏸' : '🔊'} ${listen} · ${short}`;
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { lang, nextLang, cycleLang } = useLangCycle();
  const i18n = useRtdbI18n(lang);
  const { t } = i18n;
  const deckData = useDeckData();
  const audio = useAudioPlayer();
  const progress = useProgress(deckData.deck, deckData.deckItems);
  const [flipped, setFlipped] = useState(false);

  const { deck, meta, counts, total, firstItem, loading } = deckData;
  const { stats } = progress;
  const { stop: stopAudio } = audio;

  // 트랙을 바꾸면 카드 뒤집기·재생 상태를 초기화한다(라이브 switchDeck → stopSpeaking · renderCard(true)).
  useEffect(() => {
    setFlipped(false);
    stopAudio();
  }, [deck, stopAudio]);

  const first = firstItem;
  const firstId = first ? first.id : null;
  const seen = firstId ? progress.isSeen(firstId) : false;
  const known = firstId ? progress.isKnown(firstId) : false;
  const liked = firstId ? progress.isLiked(firstId) : false;
  const exprActive = first ? audio.isActive(first, 'e') : false;
  const exActive = first ? audio.isActive(first, 'ex') : false;

  const handleFlip = () => {
    if (!first) return;
    const next = !flipped;
    setFlipped(next);
    // 라이브와 동일: 카드를 뒤집어 뜻을 볼 때 '본 기록'에 넣는다.
    if (next) progress.markSeen(first.id);
  };

  const handleDeckCycle = () => {
    deckData.cycleDeck();
  };

  const themeText = isDark ? t('menuThemeDark') : t('menuThemeLight');
  const audioDetail = `${audio.status}${audio.lastSource ? ` · ${audio.lastSource}` : ''}`;
  const quizText =
    stats.lastQuizScore !== null
      ? `${t('quizLabel')}: ${stats.lastQuizScore} / ${stats.lastQuizTotal ?? 10}`
      : t('quizNotStarted');

  return (
    <main className="de2">
      <header className="de2-head">
        <p className="de2-eyebrow">Step 2 · Vite + React + TypeScript</p>
        <h1 className="de2-title">Daily Express</h1>
        <p className="de2-sub">
          {meta.flag} {deckLabel(lang, deck)} · {total} expressions
        </p>
      </header>

      <div className="de2-bar" role="group" aria-label="settings">
        <button id="deckToggleBtn" type="button" className="de2-btn de2-btn-accent" onClick={handleDeckCycle}>
          {meta.flag} {meta.badge} <span aria-hidden="true">⇄</span>{' '}
          {DECK_META[deck === 'en' ? 'ja' : 'en'].flag} {DECK_META[deck === 'en' ? 'ja' : 'en'].badge}
        </button>
        <button id="langCycleBtn" type="button" className="de2-btn" onClick={cycleLang}>
          🌐 {LANG_META[lang].short} <span className="de2-next">→ {LANG_META[nextLang].short}</span>
        </button>
        <button id="themeToggleBtn" type="button" className="de2-btn" aria-pressed={isDark} onClick={toggleTheme}>
          {themeText}
        </button>
      </div>

      <section className="de2-card" id="previewCard" aria-label="first expression preview">
        <div className="de2-card-top">
          <span className="de2-badge">
            {meta.flag} {meta.badge} · {first ? first.id : '--'}
          </span>
          <span className="de2-badge-soft" id="deckCount">
            {counts[deck]} / {total} · EN {counts.en} · JA {counts.ja}
          </span>
        </div>

        {first ? (
          <>
            {first.r ? <p className="de2-reading">{first.r}</p> : null}
            <h2 className="de2-expr" id="frontExpr">
              {first.e}
            </h2>

            {flipped ? (
              <div className="de2-detail" id="cardBack">
                <p className="de2-ko">{first.k}</p>
                <p className="de2-en">{first.m}</p>
                <p className="de2-why">{first.w}</p>
                <p className="de2-example">{first.x}</p>
                <p className="de2-source">출처 · {first.source?.trim() || 'Daily Express · Core'}</p>
              </div>
            ) : null}

            <div className="de2-actions">
              <button id="cardFlipBtn" type="button" className="de2-btn" onClick={handleFlip}>
                {flipLabel(lang, flipped)}
              </button>
              <button
                id="speakExprBtn"
                type="button"
                className="de2-btn"
                aria-pressed={exprActive}
                onClick={() => audio.toggle(first, 'e')}
              >
                {audioButtonLabel(first, 'e', exprActive, t('dockListen'))}
              </button>
            </div>

            {flipped ? (
              <div className="de2-actions">
                <button
                  id="speakExampleBtn"
                  type="button"
                  className="de2-btn"
                  aria-pressed={exActive}
                  onClick={() => audio.toggle(first, 'ex')}
                >
                  {audioButtonLabel(first, 'ex', exActive, t('dockListen'))}
                </button>
              </div>
            ) : null}

            <div className="de2-actions">
              <button
                id="likeBtn"
                type="button"
                className="de2-btn"
                aria-pressed={liked}
                onClick={() => progress.toggleLike(first.id)}
              >
                {t('browseFilterLiked', { n: stats.liked })}
              </button>
              <button
                id="knowBtn"
                type="button"
                className="de2-btn"
                aria-pressed={known}
                onClick={() => progress.toggleKnown(first.id)}
              >
                {t('markKnow')}
              </button>
              <span className="de2-btn de2-btn-static" id="seenBadge" data-seen={seen ? 'true' : 'false'}>
                {seen ? '✓' : '○'} {t('seenUnit')} {stats.seen}
              </span>
            </div>
          </>
        ) : (
          <p className="de2-hint">{loading ? 'Loading…' : t('emptyList')}</p>
        )}
      </section>

      <div className="de2-stats" aria-label="study stats">
        <span className="de2-stat">
          <b id="statSeen">{stats.seen}</b> {t('seenUnit')}
        </span>
        <span className="de2-stat">
          <b id="statKnown">{stats.known}</b> {t('knownUnit')}
        </span>
        <span className="de2-stat">
          <b id="statDue">{stats.due}</b> {t('dueUnit')}
        </span>
        <span className="de2-stat" id="statQuiz">
          {quizText}
        </span>
        <span className="de2-stat">
          {t('reviewCurrentStreak')} <b id="statStreak">{stats.currentStreak}</b>
        </span>
        <span className="de2-stat" id="statToday">
          today EN {stats.today.enSeen} · JA {stats.today.jaSeen} · {t('knownUnit')} {stats.today.known} ·{' '}
          {t('quizLabel')} {stats.today.quiz}
        </span>
      </div>

      {audio.error ? (
        <p className="de2-error" id="audioError" role="alert">
          {audio.error}
        </p>
      ) : null}

      <p className="de2-status" id="statusLine">
        data {deckData.source}
        {deckData.syncStatus !== 'idle' ? `/${deckData.syncStatus}` : ''} · i18n {i18n.source}
        {i18n.status !== 'idle' ? `/${i18n.status}` : ''} v{i18n.version} · audio {audioDetail}
        {audio.lastPath ? ` · ${audio.lastPath}` : ''}
      </p>
    </main>
  );
}
