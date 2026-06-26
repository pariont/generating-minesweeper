export type CellState = 'hidden' | 'revealed' | 'flagged';
export interface Cell {
  row: number;
  col: number;
  isMine: boolean;
  adjacentMines: number;
  state: CellState;
}
export interface ChunkKey {
  chunkRow: number;
  chunkCol: number;
}
// Change these as wanted for an easier/more difficult game
export const CHUNK_SIZE = 16;
export const MINE_DENSITY = 0.18;
export const CELL_SIZE = 36;