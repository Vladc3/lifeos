// Diary reads and writes run one after another: plugin-sql has a pool, so two
// saves at once could land in the wrong order, and a screen opened right after
// another must read what that one has just saved. Module level: outlives both.
let last: Promise<unknown> = Promise.resolve();

export function queued<T>(work: () => Promise<T>): Promise<T> {
  const result = last.then(work);
  last = result.catch(() => undefined);
  return result;
}
