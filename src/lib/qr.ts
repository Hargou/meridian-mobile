import { create } from 'qrcode/lib/core/qrcode';

export interface QrMatrix {
  size: number;
  version: number;
  /** Row-major dark modules. */
  modules: boolean[];
}

/** Build a QR matrix on the phone. The room link never leaves the device to be drawn. */
export function qrMatrix(text: string): QrMatrix {
  const value = text.trim();
  if (!value) throw new Error('Nothing to encode.');
  const qr = create(value, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const modules: boolean[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      modules.push(qr.modules.get(row, col) === 1);
    }
  }
  return { size, version: qr.version, modules };
}

export function qrDark(matrix: QrMatrix, row: number, col: number): boolean {
  if (row < 0 || col < 0 || row >= matrix.size || col >= matrix.size) return false;
  return matrix.modules[row * matrix.size + col] === true;
}

/** Finder squares sit in three corners of every QR code. */
export function hasFinderPattern(matrix: QrMatrix): boolean {
  const last = matrix.size - 7;
  return finderAt(matrix, 0, 0) && finderAt(matrix, 0, last) && finderAt(matrix, last, 0);
}

function finderAt(matrix: QrMatrix, row: number, col: number): boolean {
  for (let y = 0; y < 7; y += 1) {
    for (let x = 0; x < 7; x += 1) {
      const edge = y === 0 || x === 0 || y === 6 || x === 6;
      const core = y >= 2 && y <= 4 && x >= 2 && x <= 4;
      const dark = qrDark(matrix, row + y, col + x);
      if (edge || core ? !dark : dark) return false;
    }
  }
  return true;
}
