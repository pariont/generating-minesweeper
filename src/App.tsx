import { useState, useCallback, useRef } from 'react';
import Board from './components/Board';
import './App.css';
function App() {
  const [flagCount, setFlagCount] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [gameWon, setGameWon] = useState(false); // future use
  const [resetKey, setResetKey] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [globalSeed] = useState(() => Math.floor(Math.random() * 0xffffffff));
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const startTimer = useCallback(() => {
    if (timerRunning) return;
    setTimerRunning(true);
    startTimeRef.current = Date.now() - elapsedMs;
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - (startTimeRef.current ?? Date.now()));
    }, 100);
  }, [timerRunning, elapsedMs]);
  const stopTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setTimerRunning(false);
  }, []);
  const handleRevealFirst = useCallback(() => {
    startTimer();
  }, [startTimer]);
  const handleMineHit = useCallback(() => {
    stopTimer();
    setGameOver(true);
  }, [stopTimer]);
  const handleFlagChange = useCallback((delta: number) => {
    setFlagCount(f => Math.max(0, f + delta));
    startTimer();
  }, [startTimer]);
  const handleReset = useCallback(() => {
    stopTimer();
    setElapsedMs(0);
    setFlagCount(0);
    setGameOver(false);
    setGameWon(false);
    setTimerRunning(false);
    startTimeRef.current = null;
    setResetKey(k => k + 1);
  }, [stopTimer]);
  const formatTime = (ms: number) => {
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60).toString().padStart(2, '0');
    const secs = (totalSec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };
  return (
    <div className="app">
      <header className="toolbar">
        <div className="toolbar-left">
          <span className="toolbar-title">Minesweeper</span>
          <span className="toolbar-sub">∞ Infinite Field</span>
        </div>
        <div className="toolbar-center">
          <div className="stat-chip">
            <img src="/mines/flag.svg" alt="flags" className="chip-icon" />
            <span>{flagCount}</span>
          </div>
          <button
            className={`reset-btn ${gameOver ? 'game-over' : gameWon ? 'game-won' : ''}`}
            onClick={handleReset}
            title="New Game"
          >
            {gameOver ? '💥' : gameWon ? '😎' : '🙂'} // Basic Windows Emojis (Unsure on behavior with other OS such as Apple or Android)
          </button>
          <div className="stat-chip">
            <span className="timer-icon">⏱</span>
            <span className="timer-display">{formatTime(elapsedMs)}</span>
          </div>
        </div>
        <div className="toolbar-right">
          <span className="hint-text">Right-click / long-press to flag</span>
        </div>
      </header>
      {gameOver && (
        <div className="overlay-banner">
          Failed — <button className="inline-btn" onClick={handleReset}>Try Again?</button>
        </div>
      )}
      <Board
        globalSeed={globalSeed}
        onMineHit={handleMineHit}
        onFlagChange={handleFlagChange}
        onRevealFirst={handleRevealFirst} 
        gameOver={gameOver}
        resetKey={resetKey}
      />
    </div>
  );
}
export default App;