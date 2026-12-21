/** How many blind photos to keep, never more than the open slots. */
export function surpriseTarget(slots: number, want = 3): number {
  const open = Math.max(0, Math.floor(slots));
  const asked = Math.max(0, Math.floor(want));
  return Math.min(open, asked);
}

/** Live counter while a surprise batch uploads. `done` is how many already landed. */
export function surpriseProgress(done: number, target: number): string {
  const total = Math.max(0, Math.floor(target));
  if (total <= 0) return 'No spots left.';
  const current = Math.min(total, Math.max(1, Math.floor(done) + 1));
  return `Uploading ${current} of ${total}…`;
}

export function surpriseTries(target: number): number {
  const goal = Math.max(1, Math.floor(target));
  return Math.min(80, Math.max(goal * 10, goal + 12));
}

export type SurpriseUpload = 'kept' | 'skip' | 'stop';

/** Draw blind photos until the target lands, skipping ones that cannot be kept. */
export async function uploadSurpriseBatch<T>(options: {
  target: number;
  maxTries: number;
  next: () => Promise<T | null>;
  ready: (item: T) => boolean;
  upload: (item: T) => Promise<SurpriseUpload>;
  onProgress?: (label: string, kept: number, tried: number) => void;
  alive?: () => boolean;
}): Promise<{ kept: number; tried: number }> {
  const target = Math.max(0, Math.floor(options.target));
  let kept = 0;
  let tried = 0;
  while (kept < target && tried < options.maxTries && (options.alive?.() ?? true)) {
    tried += 1;
    options.onProgress?.(surpriseProgress(kept, target), kept, tried);
    const item = await options.next();
    if (!item) break;
    if (!options.ready(item)) continue;
    const result = await options.upload(item);
    if (result === 'stop') break;
    if (result === 'kept') kept += 1;
  }
  return { kept, tried };
}
