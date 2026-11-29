import { useState } from 'react';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { ProgressBar } from '../components/ProgressBar';
import { TibetanGlyph } from '../components/TibetanGlyph';
import type { TibetanLetter } from '../data/alphabet';
import type { GameMode } from '../hooks/useGameState';
import type { InkRaster } from '../utils/evaluateDrawing';
import './DrawingQuizScreen.css';

interface Props {
  letters: TibetanLetter[];
  currentIndex: number;
  mode: GameMode;
  guidedDrawing: boolean;
  onNext: () => void;
  onBack: () => void;
  onReplay: () => void;
}

export function DrawingQuizScreen({
  letters,
  currentIndex,
  mode,
  guidedDrawing,
  onNext,
  onBack,
  onReplay,
}: Props) {
  const letter = letters[currentIndex];
  const [submission, setSubmission] = useState<{ letterId: string; ink: InkRaster } | null>(null);
  const showExample = submission?.letterId === letter.id;

  if (mode === 'drawing-results') {
    return (
      <div className="drawing-complete">
        <span className="drawing-complete-icon" aria-hidden="true">✍️</span>
        <h1>Practice complete</h1>
        <p>You reviewed {letters.length} consonants. No score was recorded.</p>
        <div className="drawing-complete-actions">
          <button className="drawing-next-btn" onClick={onReplay}>Practice again</button>
          <button className="drawing-back-btn" onClick={onBack}>Home</button>
        </div>
      </div>
    );
  }

  return (
    <div className="drawing-quiz-screen">
      <div className="screen-header">
        <button className="back-btn" onClick={onBack}>← Back</button>
        <ProgressBar current={currentIndex + 1} total={letters.length} />
      </div>

      <p className="drawing-mode-note">
        Unscored practice · Uchen font examples are prototypes, not validated handwriting references.
      </p>
      <h1 className="drawing-prompt">Draw the Tibetan letter for “{letter.wylie}”</h1>

      <div className="drawing-layout">
        <DrawingCanvas
          key={letter.id}
          disabled={showExample}
          guide={guidedDrawing ? letter : undefined}
          onReveal={(ink) => setSubmission({ letterId: letter.id, ink })}
        />
        {showExample && (
          <section className="drawing-example" aria-labelledby="example-heading">
            <h2 id="example-heading">Reference example</h2>
            <TibetanGlyph className="drawing-example-glyph" letter={letter} />
            <p>This font-rendered example is for visual reference only; your drawing was not graded.</p>
          </section>
        )}
      </div>

      {showExample && (
        <div className="drawing-feedback" role="status" aria-live="polite">
          <p>Compare your drawing with the example. There is no handwriting score in this practice mode.</p>
          <button className="drawing-next-btn" onClick={onNext}>
            {currentIndex + 1 === letters.length ? 'Finish practice' : 'Next letter'}
          </button>
        </div>
      )}
    </div>
  );
}
