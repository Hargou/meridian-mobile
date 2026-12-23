export function motionMs(reduced: boolean, ms: number): number {
  return reduced ? 0 : ms;
}

export function modalAnimation(reduced: boolean): 'none' | 'slide' {
  return reduced ? 'none' : 'slide';
}
