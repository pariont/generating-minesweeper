import React, { memo, useEffect, useRef } from 'react';
import { Cell as CellType } from '../game/types';
interface CellProps {
  cell: CellType;
  onReveal: (row: number, col: number) => void;
  onFlag: (row: number, col: number) => void;
  onChord: (row: number, col: number) => void;
  gameOver: boolean;
}
const Cell: React.FC<CellProps> = memo(({ cell, onReveal, onFlag, onChord, gameOver }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'f' || e.key === 'F') { // Allows you to reveal more spaces when you click a space if there is already a flag placed matching that mine count (chording).
        if (el.matches(':hover')) {
          e.preventDefault();
          if (!gameOver && cell.state !== 'revealed') {
            onFlag(cell.row, cell.col);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [cell, gameOver, onFlag]);

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (gameOver || cell.state === 'flagged') return;    
    if (cell.state === 'revealed') {
      onChord(cell.row, cell.col);
      return;
    }
    onReveal(cell.row, cell.col);
  };
  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (gameOver || cell.state === 'revealed') return;
    onFlag(cell.row, cell.col);
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    e.preventDefault();
  };
  let content: React.ReactNode = null;
  let className = 'cell';
  if (cell.state === 'revealed') {
    className += ' revealed';
    if (cell.isMine) {
      className += ' mine';
      content = (
        <img src="/mines/mine.svg" alt="mine" className="cell-icon" />
      );
    } else if (cell.adjacentMines > 0) {
      content = (
        <span
          className="cell-number"
          style={{ 
            color: NUMBER_COLORS[cell.adjacentMines] ?? '#000',
            fontSize: '1.15rem',
            fontWeight: 900
          }}
        >
          {cell.adjacentMines}
        </span>
      );
    } else {
      content = null; 
    }
  } else if (cell.state === 'flagged') {
    className += ' flagged';
    content = (
      <img src="/mines/flag.svg" alt="flag" className="cell-icon" /> // Attempted using SVG files but they would not work, used colored text instead.
    );
  } else {
    className += ' hidden';
  }
  return (
    <div
      ref={ref}
      className={className}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      onTouchEnd={handleTouchEnd}
      tabIndex={-1}
      role="button"
      aria-label={
        cell.state === 'flagged'
          ? 'Flagged cell'
          : cell.state === 'revealed'
          ? cell.isMine
            ? 'Mine'
            : cell.adjacentMines > 0
            ? `${cell.adjacentMines} adjacent mines`
            : 'Empty'
          : 'Hidden cell'
      }
    >
      {content}
    </div>
  );
});
const NUMBER_COLORS: Record<number, string> = {
  1: '#1565c0',
  2: '#2e7d32',
  3: '#c62828',
  4: '#4527a0',
  5: '#6d1a1a',
  6: '#00695c',
  7: '#000000',
  8: '#424242',
};
Cell.displayName = 'Cell';
export default Cell;