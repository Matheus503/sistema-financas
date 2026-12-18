export type PixCsvEntry = { id: string; date: string; description: string; amount: number; note: string };

export function makeSavedEntriesUnique(entries: PixCsvEntry[]) {
  const seen = new Set<string>();
  return entries.map((entry, index) => {
    if (seen.has(entry.id)) return { ...entry, id: `${entry.id}#${index + 1}` };
    seen.add(entry.id);
    return entry;
  });
}
