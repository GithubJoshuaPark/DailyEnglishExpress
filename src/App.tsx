const STEPS = [
  { id: 1, label: 'Vite 6 + React 19 + TS 5.7 골격 & PR CI', state: 'now' },
  { id: 2, label: '타입 · 스타일 · 핵심 훅 이관', state: 'next' },
  { id: 3, label: 'UI 컴포넌트 분할 이관', state: 'next' },
  { id: 4, label: '공통 기능 · public 자산 · 검증 호환', state: 'next' },
  { id: 5, label: 'index.html 라이브 전환 & Pages Actions 배포', state: 'next' },
] as const;

export default function App() {
  return (
    <main className="step1">
      <header className="step1__header">
        <p className="step1__eyebrow">Step 1 · Vite + React + TypeScript</p>
        <h1>Daily Express</h1>
        <p className="step1__lead">
          라이브 앱(<code>index.html</code>)은 그대로 두고, React 전환 골격만 먼저 세운 화면입니다.
        </p>
      </header>

      <section className="card" aria-label="전환 단계">
        <h2>전환 단계</h2>
        <ol className="steps">
          {STEPS.map((step) => (
            <li key={step.id} data-state={step.state}>
              <span className="steps__id">Step {step.id}</span>
              <span>{step.label}</span>
            </li>
          ))}
        </ol>
      </section>

      <footer className="step1__footer">
        <span>
          base: <code>{import.meta.env.BASE_URL}</code>
        </span>
        <span>
          entry: <code>index.vite.html</code>
        </span>
      </footer>
    </main>
  );
}
