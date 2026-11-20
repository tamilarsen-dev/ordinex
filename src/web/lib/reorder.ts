/** After a drag, the rows whose `sort` must change so the list reads 0..n-1 in the new order. */
export function sortChanges(before: { id: string; sort: number }[], afterIds: string[]): { id: string; sort: number }[] {
  const current = new Map(before.map((r) => [r.id, r.sort]));
  return afterIds.flatMap((id, index) => (current.get(id) === index ? [] : [{ id, sort: index }]));
}
