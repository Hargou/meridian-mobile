export interface LayoutScale {
  short: boolean;
  homeTitle: number;
  homeLine: number;
  roomCode: number;
  roomCodeSpacing: number;
  playMap: number;
  revealMap: number;
  revealPhoto: number;
  roulettePhoto: number;
  qrSize: number;
}

/** iPhone SE is 375×667. Dynamic Island phones are taller, so the short layout is the one that must still fit. */
export function layoutScale(width: number, height: number): LayoutScale {
  const short = height < 700 || width < 380;
  return {
    short,
    homeTitle: short ? 34 : 48,
    homeLine: short ? 36 : 50,
    roomCode: short ? 42 : 64,
    roomCodeSpacing: short ? 3 : 6,
    playMap: short ? 148 : 210,
    revealMap: short ? 196 : 260,
    revealPhoto: short ? 168 : 220,
    roulettePhoto: short ? 210 : 280,
    qrSize: short ? 176 : 208,
  };
}
