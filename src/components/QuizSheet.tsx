import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ExpressionItem, I18nVars, QuizMistake, UiLang } from '../types/express';
import { shuffleArray } from '../utils/deckHelpers';

/**
 * 퀴즈 시트 — 라이브 `js/daily-express-app.js` `buildQuiz()` · `renderQuizQuestion()` · `renderQuizEnd()` 이식.
 *
 *   · 10문제: 미학습(unseen) 을 먼저 섞고, 그다음 학습한 카드를 섞어 10개를 뽑은 뒤 다시 섞는다
 *   · 홀수/짝수 교대: 0 = 표현 → 뜻 고르기(4지선다), 1 = 뜻 → 표현 고르기(4지선다)
 *   · 정답/오답 즉시 피드백(표현 · 뜻 · 설명) → 다음 문제 / 결과 보기
 *   · 결과: 점수 · 점수대별 메시지 · 오답 목록 · 다시 풀기 / 카드로 돌아가기
 *   · 결과 저장은 `useProgress.recordQuiz(score, mistakes, total)` (퀴즈 기록 최신 10개 · 일일 로그 quiz +1)
 *     P1-12 — total 은 10 하드코딩이 아닌 실제 출제 문항 수(`quiz.indices.length`)를 넘긴다.
 */

/** 최대 출제 문항 수 — 실제 출제 수는 덱 크기에 따라 이보다 작을 수 있다(P1-12). */
const QUIZ_MAX_QUESTIONS = 10;

interface Question {
  targetIdx: number;
  type: 0 | 1;
  optionIdxs: number[];
  chosen: number | null;
}

interface QuizState {
  indices: number[];
  current: number;
  score: number;
  mistakes: ExpressionItem[];
  finished: boolean;
  question: Question | null;
}

export interface QuizSheetProps {
  open: boolean;
  onClose: () => void;
  items: ExpressionItem[];
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  isSeen: (id: string) => boolean;
  recordQuiz: (score: number, mistakes?: QuizMistake[], total?: number) => void;
}

function makeQuestion(items: ExpressionItem[], indices: number[], current: number): Question {
  const targetIdx = indices[current];
  const type: 0 | 1 = current % 2 === 0 ? 0 : 1;
  const distractors: number[] = [];
  const pool: number[] = [];
  for (let i = 0; i < items.length; i++) {
    if (i !== targetIdx) pool.push(i);
  }
  while (distractors.length < 3 && pool.length > 0) {
    const r = Math.floor(Math.random() * pool.length);
    distractors.push(pool.splice(r, 1)[0]);
  }
  const optionIdxs = shuffleArray([targetIdx, ...distractors]);
  return { targetIdx, type, optionIdxs, chosen: null };
}

function scoreMessageKey(score: number): string {
  if (score === 10) return 'quizMsg10';
  if (score >= 8) return 'quizMsg8';
  if (score >= 5) return 'quizMsg5';
  return 'quizMsg0';
}

export function QuizSheet({ open, onClose, items, lang, t, isSeen, recordQuiz }: QuizSheetProps) {
  const [quiz, setQuiz] = useState<QuizState | null>(null);

  const buildQuiz = useCallback(() => {
    if (!items.length) {
      setQuiz(null);
      return;
    }
    const unseen: number[] = [];
    const seen: number[] = [];
    for (let i = 0; i < items.length; i++) {
      if (isSeen(String(items[i].id))) seen.push(i);
      else unseen.push(i);
    }
    const candidateIndices = shuffleArray(unseen).concat(shuffleArray(seen)).slice(0, QUIZ_MAX_QUESTIONS);
    const indices = shuffleArray(candidateIndices);
    if (!indices.length) {
      setQuiz(null);
      return;
    }
    setQuiz({
      indices,
      current: 0,
      score: 0,
      mistakes: [],
      finished: false,
      question: makeQuestion(items, indices, 0),
    });
  }, [items, isSeen]);

  // open 이 true 가 될 때만 새 퀴즈를 만든다(진행 중 progress 변경으로 퀴즈가 리셋되지 않도록 ref 사용).
  const buildQuizRef = useRef(buildQuiz);
  buildQuizRef.current = buildQuiz;
  useEffect(() => {
    if (open) buildQuizRef.current();
  }, [open]);

  const handleChoose = (optIdx: number) => {
    if (!quiz || !quiz.question || quiz.question.chosen !== null) return;
    const q = quiz.question;
    const target = items[q.targetIdx];
    const isCorrect = optIdx === q.targetIdx;
    setQuiz({
      ...quiz,
      score: isCorrect ? quiz.score + 1 : quiz.score,
      mistakes: isCorrect ? quiz.mistakes : [...quiz.mistakes, target],
      question: { ...q, chosen: optIdx },
    });
  };

  const handleNext = () => {
    if (!quiz || !quiz.question) return;
    const nextCurrent = quiz.current + 1;
    if (nextCurrent < quiz.indices.length) {
      setQuiz({
        ...quiz,
        current: nextCurrent,
        question: makeQuestion(items, quiz.indices, nextCurrent),
      });
      return;
    }
    recordQuiz(
      quiz.score,
      quiz.mistakes.map((m) => ({ id: m.id || '', e: m.e, k: m.k })),
      quiz.indices.length,
    );
    setQuiz({ ...quiz, finished: true, question: null });
  };

  let body: ReactNode = null;

  if (!items.length) {
    body = (
      <div style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--muted)', fontWeight: 600 }}>
        {t('emptyList')}
      </div>
    );
  } else if (!quiz) {
    body = null;
  } else if (quiz.finished) {
    const score = quiz.score;
    const message = t(scoreMessageKey(score));
    body = (
      <>
        <div style={{ textAlign: 'center', padding: '18px 0' }}>
          <div
            style={{
              fontSize: '14px',
              fontWeight: 800,
              color: 'var(--muted)',
              textTransform: 'uppercase',
            }}
          >
            {t('quizFinished')}
          </div>
          <div style={{ fontSize: '56px', fontWeight: 800, color: 'var(--accent)', margin: '12px 0' }}>
            {score} / {quiz.indices.length}
          </div>
          <div style={{ fontSize: '15px', lineHeight: 1.5, color: 'var(--ink)', marginBottom: '20px' }}>
            {message}
          </div>
        </div>
        {quiz.mistakes.length > 0 ? (
          <>
            <h3>
              {t('quizReview')} ({quiz.mistakes.length}):
            </h3>
            <ul>
              {quiz.mistakes.map((m, idx) => (
                <li key={`${m.id}-${idx}`}>
                  <b>{m.e}</b> — {lang === 'en' ? m.m : m.k}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '20px' }}>
          <button type="button" className="btn-primary" id="btnPlayAgain" onClick={buildQuiz}>
            {t('quizPlayAgain')}
          </button>
          <button
            type="button"
            className="opt-btn"
            style={{ textAlign: 'center' }}
            id="btnBackCards"
            onClick={onClose}
          >
            {t('quizBackCards')}
          </button>
        </div>
      </>
    );
  } else if (quiz.question) {
    const q = quiz.question;
    const target = items[q.targetIdx];
    /* P1-12 — 진행률 · 문제 번호도 10 고정이 아닌 실제 출제 문항 수 기준 */
    const totalQuestions = quiz.indices.length;
    const progressPct = (quiz.current / totalQuestions) * 100;
    const meaningText = lang === 'en' ? target.m : target.k;
    const chosen = q.chosen;
    const isCorrect = chosen === q.targetIdx;
    body = (
      <>
        <div className="quiz-progress">
          <div className="quiz-bar" style={{ width: `${progressPct}%` }} />
        </div>
        <div className="quiz-q-label">
          {quiz.current + 1} / {totalQuestions} · {q.type === 0 ? t('quizQ0') : t('quizQ1')}
        </div>
        <div className="quiz-question">{q.type === 0 ? target.e : target.m}</div>
        <div className="quiz-options">
          {q.optionIdxs.map((optIdx) => {
            const optItem = items[optIdx];
            const label = q.type === 0 ? optItem.m : optItem.e;
            let cls = 'opt-btn';
            if (chosen !== null) {
              if (optIdx === q.targetIdx) cls += ' correct';
              else if (optIdx === chosen) cls += ' wrong';
            }
            return (
              <button
                key={`${quiz.current}-${optIdx}`}
                type="button"
                className={cls}
                data-idx={optIdx}
                disabled={chosen !== null}
                onClick={() => handleChoose(optIdx)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <div
          className="quiz-feedback"
          id="quizFeedback"
          style={{ display: chosen !== null ? 'block' : 'none' }}
        >
          {chosen !== null ? (
            isCorrect ? (
              <>
                <strong>{t('quizCorrect')}</strong>
                <br />
                {target.e} — {meaningText}
                <br />
                {target.w}
              </>
            ) : (
              <>
                <strong>{t('quizWrong')}</strong> <b>{target.e}</b> — {meaningText}
                <br />
                {target.w}
              </>
            )
          ) : null}
        </div>
        <button
          type="button"
          className="btn-primary"
          id="quizNextBtn"
          style={{ display: chosen !== null ? 'flex' : 'none', margin: '14px auto 0' }}
          onClick={handleNext}
        >
          {quiz.current === totalQuestions - 1 ? t('quizSeeScore') : t('quizNext')}
        </button>
      </>
    );
  }

  return (
    <div className={`sheet-overlay${open ? ' open' : ''}`} id="quizSheet">
      <div className="sheet">
        <div className="sheet-header">
          <div className="sheet-title" id="quizTitle">
            {t('quizTitle')}
          </div>
          <button type="button" className="btn-close" id="quizCloseBtn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sheet-body" id="quizBody">
          {body}
        </div>
      </div>
    </div>
  );
}
