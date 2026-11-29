import './HomeScreen.css';
import { REFERENCE_LICENSE_URL } from '../data/drawingReferences';

interface Props {
  onOverview: () => void;
  onFlashcard: () => void;
  onQuiz: () => void;
  onDrawingQuiz: () => void;
}

export function HomeScreen({ onOverview, onFlashcard, onQuiz, onDrawingQuiz }: Props) {
  return (
    <div className="home">
      <div className="home-hero">
        <h1 className="home-title">
          <span className="tibetan-big">བོད་ཡིག</span>
          <span className="subtitle">Learn Tibetan Script</span>
        </h1>
        <p className="home-desc">
          Master the Tibetan alphabet through flashcards, quizzes, and drawing practice.
        </p>
      </div>

      <div className="mode-cards">
        <button className="mode-card overview-card" onClick={onOverview}>
          <span className="mode-icon">📖</span>
          <h2>Overview</h2>
          <p>Browse every letter at your own pace as a reference sheet.</p>
        </button>
        <button className="mode-card flashcard-card" onClick={onFlashcard}>
          <span className="mode-icon">🃏</span>
          <h2>Flashcards</h2>
          <p>Study at your own pace. Flip each card to reveal the romanization.</p>
        </button>
        <button className="mode-card quiz-card" onClick={onQuiz}>
          <span className="mode-icon">⚡</span>
          <h2>Quiz</h2>
          <p>Test your knowledge. Pick the correct romanization and earn points!</p>
        </button>
        <button className="mode-card drawing-card" onClick={onDrawingQuiz}>
          <span className="mode-icon">✍️</span>
          <h2>Drawing practice</h2>
          <p>Practice drawing consonants and compare with font-rendered examples. Unscored.</p>
        </button>
      </div>

      <div className="stats-hint">
        <span>Made by Espen Bjørnsen, procrastinating instead of actually studying Tibetan script.</span>
      </div>
      <p className="stats-hint">
        Uchen print forms · Noto Project Authors · <a href={REFERENCE_LICENSE_URL}>Font license (OFL 1.1)</a>
      </p>
    </div>
  );
}
