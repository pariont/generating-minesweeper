import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { generateChunk, floodReveal } from '../game/minesweeperEngine';
import { Cell as CellType, CHUNK_SIZE, CELL_SIZE } from '../game/types';
import CellComponent from './Cell';
interface BoardProps {
  globalSeed: number;
  onMineHit: () => void;
  onFlagChange: (delta: number) => void;
  onRevealFirst?: () => void;
  gameOver: boolean;
  resetKey: number;
}
const LOAD_RADIUS = 2;
type ChunkMap = Map<string, CellType[][]>;
function chunkKey(cr: number, cc: number) {
  return `${cr},${cc}`;
}
const Board: React.FC<BoardProps> = ({
  globalSeed,
  onMineHit,
  onFlagChange,
  onRevealFirst,
  gameOver,
  resetKey,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [chunks, setChunks] = useState<ChunkMap>(new Map());
  const [visibleChunks, setVisibleChunks] = useState<Set<string>>(new Set());
  const [safeZone, setSafeZone] = useState<{r: number, c: number} | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const getVisibleChunkRange = useCallback(() => {
    const el = containerRef.current;
    if (!el) return { minCR: 0, maxCR: 3, minCC: 0, maxCC: 5 };
    const scrollTop = el.scrollTop;
    const scrollLeft = el.scrollLeft;
    const chunkPx = CHUNK_SIZE * CELL_SIZE;
    const minCR = Math.max(0, Math.floor(scrollTop / chunkPx) - LOAD_RADIUS);
    const maxCR = Math.floor((scrollTop + el.clientHeight) / chunkPx) + LOAD_RADIUS;
    const minCC = Math.max(0, Math.floor(scrollLeft / chunkPx) - LOAD_RADIUS);
    const maxCC = Math.floor((scrollLeft + el.clientWidth) / chunkPx) + LOAD_RADIUS;
    return { minCR, maxCR, minCC, maxCC };
  }, []);
  const loadVisibleChunks = useCallback(async () => {
    const { minCR, maxCR, minCC, maxCC } = getVisibleChunkRange();
    const needed = new Set<string>();
    for (let cr = minCR; cr <= maxCR; cr++) {
      for (let cc = minCC; cc <= maxCC; cc++) {
        needed.add(chunkKey(cr, cc));
      }
    }
    setVisibleChunks(needed);
    const toGenerate: string[] = [];
    needed.forEach(key => {
      if (!chunks.has(key)) toGenerate.push(key);
    });
    if (toGenerate.length === 0) return;
    const generated = await Promise.all(
      toGenerate.map(async key => {
        const [cr, cc] = key.split(',').map(Number);
        try {
          const cells = await generateChunk(cr, cc, globalSeed, safeZone);
          return { key, cells };
        } catch (e) {
          console.error('generate_chunk failed:', e);
          return null;
        }
      })
    );
    if (generated.length > 0) {
      setChunks(prev => {
        const next = new Map(prev);
        generated.forEach(res => {
          if (res) {
            next.set(res.key, res.cells);
          }
        });
        return next;
      });
    }
  }, [getVisibleChunkRange, globalSeed, chunks, safeZone]);
  useEffect(() => {
    setChunks(new Map());
    setVisibleChunks(new Set());
    setSafeZone(null);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
      containerRef.current.scrollLeft = 0;
    }
    setTimeout(() => void loadVisibleChunks(), 50);
  }, [resetKey]);
  useEffect(() => {
    void loadVisibleChunks();
  }, [loadVisibleChunks]);
  const getCell = useCallback(
    (row: number, col: number): CellType | undefined => {
      const cr = Math.floor(row / CHUNK_SIZE);
      const cc = Math.floor(col / CHUNK_SIZE);
      const localR = row - cr * CHUNK_SIZE;
      const localC = col - cc * CHUNK_SIZE;
      if (cr < 0 || cc < 0) return undefined;
      const key = chunkKey(cr, cc);
      return chunks.get(key)?.[localR]?.[localC];
    },
    [chunks]
  );
  const revealCell = useCallback(
    async (row: number, col: number) => {
      if (gameOver) return;
      let isFirst = false;
      let activeSafeZone = safeZone;
      if (!activeSafeZone) {
        isFirst = true;
        activeSafeZone = { r: row, c: col };
        setSafeZone(activeSafeZone);
        if (onRevealFirst) onRevealFirst();
      }
      const applyReveal = (currentChunks: ChunkMap) => {
        const getCellSnapshot = (r: number, c: number): CellType | undefined => {
          const cr = Math.floor(r / CHUNK_SIZE);
          const cc = Math.floor(c / CHUNK_SIZE);
          if (cr < 0 || cc < 0) return undefined;
          return currentChunks.get(chunkKey(cr, cc))?.[r - cr * CHUNK_SIZE]?.[c - cc * CHUNK_SIZE];
        };
        const cell = getCellSnapshot(row, col);
        if (!cell || cell.state !== 'hidden') return currentChunks;
        if (cell.isMine) {
          const next = new Map(currentChunks);
          const cr = Math.floor(row / CHUNK_SIZE);
          const cc = Math.floor(col / CHUNK_SIZE);
          const key = chunkKey(cr, cc);
          const cloned = next.get(key)!.map(r => r.map(c => ({ ...c })));
          cloned[row - cr * CHUNK_SIZE][col - cc * CHUNK_SIZE].state = 'revealed';
          next.set(key, cloned);
          onMineHit();
          return next;
        }
        const toReveal = new Set<string>();
        floodReveal(row, col, getCellSnapshot, (r, c) => toReveal.add(`${r},${c}`));
        if (toReveal.size === 0) return currentChunks;
        const next = new Map(currentChunks);
        const affectedChunks = new Set<string>();
        toReveal.forEach(key => {
          const [r, c] = key.split(',').map(Number);
          affectedChunks.add(chunkKey(Math.floor(r / CHUNK_SIZE), Math.floor(c / CHUNK_SIZE)));
        });
        affectedChunks.forEach(cKey => {
          const chunk = next.get(cKey);
          if (!chunk) return;
          const [cr, cc] = cKey.split(',').map(Number);
          const cloned = chunk.map(r => r.map(c => ({ ...c })));
          toReveal.forEach(rKey => {
            const [r, c] = rKey.split(',').map(Number);
            if (Math.floor(r / CHUNK_SIZE) === cr && Math.floor(c / CHUNK_SIZE) === cc) {
              const localR = r - cr * CHUNK_SIZE;
              const localC = c - cc * CHUNK_SIZE;
              if (cloned[localR]?.[localC]?.state === 'hidden') {
                cloned[localR][localC].state = 'revealed';
              }
            }
          });
          next.set(cKey, cloned);
        });
        return next;
      };
      if (isFirst) {
        const toGenerate = Array.from(visibleChunks);
        const generated = await Promise.all(
          toGenerate.map(async key => {
            const [cr, cc] = key.split(',').map(Number);
            try {
              const cells = await generateChunk(cr, cc, globalSeed, activeSafeZone);
              return { key, cells };
            } catch (e) {
              return null;
            }
          })
        );
        setChunks(prev => {
          const next = new Map(prev);
          generated.forEach(res => {
            if (res) next.set(res.key, res.cells);
          });
          return applyReveal(next);
        });
      } else {
        setChunks(prev => applyReveal(prev));
      }
    },
    [gameOver, safeZone, visibleChunks, globalSeed, onMineHit, onRevealFirst]
  );
  const flagCell = useCallback(
    (row: number, col: number) => {
      if (gameOver) return;
      const cell = getCell(row, col);
      if (!cell || cell.state === 'revealed') return;
      const isNowFlagged = cell.state !== 'flagged';
      onFlagChange(isNowFlagged ? 1 : -1);
      setChunks(prev => {
        const cr = Math.floor(row / CHUNK_SIZE);
        const cc = Math.floor(col / CHUNK_SIZE);
        const key = chunkKey(cr, cc);
        const chunk = prev.get(key);
        if (!chunk) return prev;
        const next = new Map(prev);
        const cloned = chunk.map(r => r.map(c => ({ ...c })));
        const localR = row - cr * CHUNK_SIZE;
        const localC = col - cc * CHUNK_SIZE;
        cloned[localR][localC] = {
          ...cloned[localR][localC],
          state: isNowFlagged ? 'flagged' : 'hidden',
        };
        next.set(key, cloned);
        return next;
      });
    },
    [gameOver, getCell, onFlagChange]
  );
  const chordCell = useCallback((row: number, col: number) => {
    if (gameOver) return;
    const getCellSnapshot = (r: number, c: number): CellType | undefined => {
      const cr = Math.floor(r / CHUNK_SIZE);
      const cc = Math.floor(c / CHUNK_SIZE);
      if (cr < 0 || cc < 0) return undefined;
      return chunks.get(chunkKey(cr, cc))?.[r - cr * CHUNK_SIZE]?.[c - cc * CHUNK_SIZE];
    };
    const cell = getCellSnapshot(row, col);
    if (!cell || cell.state !== 'revealed' || cell.adjacentMines === 0) return;
    let flagCount = 0;
    const hiddenNeighbors: { r: number; c: number }[] = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        const neighbor = getCellSnapshot(nr, nc);
        if (neighbor) {
          if (neighbor.state === 'flagged') {
            flagCount++;
          } else if (neighbor.state === 'hidden') {
            hiddenNeighbors.push({ r: nr, c: nc });
          }
        }
      }
    }
    if (flagCount !== cell.adjacentMines || hiddenNeighbors.length === 0) return;
    let hitMine = false;
    const toReveal = new Set<string>();
    hiddenNeighbors.forEach(n => {
      const nCell = getCellSnapshot(n.r, n.c);
      if (nCell && nCell.isMine) {
        hitMine = true;
        toReveal.add(`${n.r},${n.c}`);
      } else {
        floodReveal(n.r, n.c, getCellSnapshot, (r, c) => toReveal.add(`${r},${c}`));
      }
    });
    if (toReveal.size === 0) return;
    setChunks(prev => {
      const next = new Map(prev);
      const affectedChunks = new Set<string>();
      toReveal.forEach(key => {
        const [r, c] = key.split(',').map(Number);
        affectedChunks.add(chunkKey(Math.floor(r / CHUNK_SIZE), Math.floor(c / CHUNK_SIZE)));
      });
      affectedChunks.forEach(cKey => {
        const chunk = next.get(cKey);
        if (!chunk) return;
        const [cr, cc] = cKey.split(',').map(Number);
        const cloned = chunk.map(r => r.map(c => ({ ...c })));
        toReveal.forEach(rKey => {
          const [r, c] = rKey.split(',').map(Number);
          if (Math.floor(r / CHUNK_SIZE) === cr && Math.floor(c / CHUNK_SIZE) === cc) {
            const localR = r - cr * CHUNK_SIZE;
            const localC = c - cc * CHUNK_SIZE;
            if (cloned[localR]?.[localC]?.state === 'hidden') {
              cloned[localR][localC].state = 'revealed';
            }
          }
        });
        next.set(cKey, cloned);
      });
      return next;
    });
    if (hitMine) {
      onMineHit();
    }
  }, [chunks, gameOver, onMineHit]);
  const handleTouchStart = useCallback(
    (e: React.TouchEvent, row: number, col: number) => {
      longPressTimer.current = setTimeout(() => {
        flagCell(row, col);
      }, 500);
    },
    [flagCell]
  );
  const handleTouchEnd = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);
  const renderedChunks = useMemo(() => {
    const chunkPx = CHUNK_SIZE * CELL_SIZE;
    return Array.from(visibleChunks)
      .filter(k => chunks.has(k))
      .map(key => {
        const [cr, cc] = key.split(',').map(Number);
        const chunk = chunks.get(key)!;
        return (
          <div
            key={key}
            className="chunk"
            style={{
              position: 'absolute',
              top: cr * chunkPx,
              left: cc * chunkPx,
              width: chunkPx,
              height: chunkPx,
            }}
          >
            {chunk.map((row, rIdx) =>
              row.map((cell, cIdx) => (
                <div
                  key={`${rIdx}-${cIdx}`}
                  style={{
                    position: 'absolute',
                    top: rIdx * CELL_SIZE,
                    left: cIdx * CELL_SIZE,
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                  }}
                  onTouchStart={e => handleTouchStart(e, cell.row, cell.col)}
                  onTouchEnd={handleTouchEnd}
                >
                  <CellComponent
                    cell={cell}
                    onReveal={revealCell}
                    onFlag={flagCell}
                    onChord={chordCell}
                    gameOver={gameOver}
                  />
                </div>
              ))
            )}
          </div>
        );
      });
  }, [visibleChunks, chunks, gameOver, revealCell, flagCell, chordCell, handleTouchStart, handleTouchEnd]);
  const VIRTUAL_WORLD = 2000 * CELL_SIZE; // Note: I can't make it actually infinite due to limitations
  return (
    <div
      ref={containerRef}
      className="board-container"
      onScroll={() => void loadVisibleChunks()}
    >
      <div
        style={{
          position: 'relative',
          width: VIRTUAL_WORLD,
          height: VIRTUAL_WORLD,
        }}
      >
        {renderedChunks}
      </div>
    </div>
  );
};
export default Board;