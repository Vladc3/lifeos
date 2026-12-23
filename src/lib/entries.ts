/** FIN-02: rows by day, newest day first; the order inside a day stays. */
export function groupByDay<T extends { date: string }>(
  rows: T[],
): { date: string; rows: T[] }[] {
  const days = new Map<string, T[]>();
  for (const row of rows)
    days.set(row.date, [...(days.get(row.date) ?? []), row]);
  return [...days]
    .map(([date, rows]) => ({ date, rows }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();

/** FIN-02: "kava" finds "Ranní káva". An empty query matches everything. */
export function matchesSearch(
  query: string,
  texts: (string | null | undefined)[],
): boolean {
  const wanted = plain(query);
  return !wanted || texts.some((text) => text && plain(text).includes(wanted));
}
