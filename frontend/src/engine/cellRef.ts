export type CellRef = string;

export interface Coord {
  col: number;
  row: number;
}

const A_CODE = "A".charCodeAt(0);

export function colToLetters(col: number): string {
  let n = col;
  let out = "";
  while (true) {
    out = String.fromCharCode(A_CODE + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
    if (n < 0) break;
  }
  return out;
}

export function lettersToCol(letters: string): number {
  let n = 0;
  for (let i = 0; i < letters.length; i++) {
    n = n * 26 + (letters.charCodeAt(i) - A_CODE + 1);
  }
  return n - 1;
}

export function toRef(coord: Coord): CellRef {
  return colToLetters(coord.col) + (coord.row + 1);
}

export function parseRef(ref: string): Coord | null {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) return null;
  const col = lettersToCol(m[1]);
  const row = parseInt(m[2], 10) - 1;
  if (row < 0) return null;
  return { col, row };
}

export function isInBounds(coord: Coord, rows: number, cols: number): boolean {
  return coord.col >= 0 && coord.col < cols && coord.row >= 0 && coord.row < rows;
}
