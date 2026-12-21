/** Server conflict, or a message that says this photo is already in the room. */
export function isDuplicateUpload(status: number, message: string): boolean {
  if (status === 409) return true;
  return /already|duplicate/i.test(message);
}

export function rememberAsset(ids: Iterable<string>, id: string): string[] {
  const next = new Set(ids);
  if (id) next.add(id);
  return [...next];
}

export function parseAssetIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}
