import { invoke } from '@tauri-apps/api/core';
import { Cell, CHUNK_SIZE, MINE_DENSITY } from './types';
interface RustCellData {
  row: number;
  col: number;
  is_mine: boolean;
  adjacent_mines: number;
}
export async function generateChunk(
  chunkRow: number,
  chunkCol: number,
  globalSeed: number,
  safeZone: { r: number, c: number } | null
): Promise<Cell[][]> {
  const flat: RustCellData[] = await invoke('generate_chunk', {
    chunkRow,
    chunkCol,
    globalSeed,
    chunkSize: CHUNK_SIZE,
    mineDensity: MINE_DENSITY,
    safeZone: safeZone ? [safeZone.r, safeZone.c] : null,
  });
  const grid: Cell[][] = Array.from({ length: CHUNK_SIZE }, () => []);
  for (const rd of flat) {
    const localR = rd.row - chunkRow * CHUNK_SIZE;
    grid[localR].push({
      row: rd.row,
      col: rd.col,
      isMine: rd.is_mine,
      adjacentMines: rd.adjacent_mines,
      state: 'hidden',
    });
  }  return grid;
}
export function floodReveal( // Breadth-First-Search (BFS) algo (Floodfill)
  startRow: number,
  startCol: number,
  getCell: (r: number, c: number) => Cell | undefined,
  setRevealed: (r: number, c: number) => void
): void {
  const queue: [number, number][] = [[startRow, startCol]];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    const key = `${r},${c}`;
    if (visited.has(key)) continue;
    visited.add(key);
    const cell = getCell(r, c);
    if (!cell || cell.state === 'flagged' || cell.isMine) continue;
    setRevealed(r, c);
    if (cell.adjacentMines === 0) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          const nKey = `${nr},${nc}`;
          if (!visited.has(nKey)) {
            const neighbour = getCell(nr, nc);
            if (neighbour && neighbour.state === 'hidden') {
              queue.push([nr, nc]);
            }
          }
        }
      }
    }
  }
}