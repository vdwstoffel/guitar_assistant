/**
 * Home's In Progress card, grouped under the books being worked through: each
 * in-progress book with the songs picked from it, plus one "Other" group for
 * everything that belongs to no such book (jam tracks, YouTube videos).
 *
 * /api/in-progress already sends the day's order (shuffled once a day, done
 * today last), so items keep it inside their group and groups are ordered by
 * it too. A book with nothing on the list still gets its header, so it stays
 * one click away when it is time to pick its next song.
 */

/** The fields of an /api/in-progress item the grouping reads. */
export interface GroupableItem {
  bookId: string | null;
  isRevisit: boolean;
}

export type PracticeGroup<B, I> =
  | { kind: "book"; book: B; items: I[] }
  | { kind: "other"; items: I[] };

/**
 * Groups with something still to do today come first, in the day's order;
 * then books with nothing on the list, in the order given; then groups that
 * are all done for today. Other is ranked like a book, so an unplayed jam
 * track is never buried under books already finished for the day. An empty
 * Other is left out.
 *
 * Revisit picks (finished songs the API mixes in) are dropped: Home shows
 * them in its own Revisit Old Tracks card.
 */
export function groupPracticeItems<B extends { id: string }, I extends GroupableItem>(
  items: I[],
  books: B[],
  isDoneToday: (item: I) => boolean,
): PracticeGroup<B, I>[] {
  const byBook = new Map<string, I[]>(books.map((b) => [b.id, []]));
  const other: I[] = [];
  for (const item of items) {
    if (item.isRevisit) continue;
    const bucket = item.bookId ? byBook.get(item.bookId) : undefined;
    if (bucket) bucket.push(item);
    else other.push(item);
  }

  const groups: PracticeGroup<B, I>[] = books.map((book) => ({ kind: "book", book, items: byBook.get(book.id)! }));
  if (other.length > 0) groups.push({ kind: "other", items: other });

  // Where each item sits in the day's order, to rank the groups by it.
  const position = new Map<I, number>(items.map((item, i) => [item, i]));
  const rank = (group: PracticeGroup<B, I>): [number, number] => {
    const todo = group.items.find((item) => !isDoneToday(item));
    if (todo) return [0, position.get(todo)!];
    if (group.items.length === 0) return [1, 0];
    return [2, position.get(group.items[0])!];
  };
  const ranks = new Map(groups.map((g) => [g, rank(g)]));
  // Stable: groups tied on rank (the empty books) keep the order given.
  return groups.sort((a, b) => {
    const [ra, pa] = ranks.get(a)!;
    const [rb, pb] = ranks.get(b)!;
    return ra - rb || pa - pb;
  });
}
