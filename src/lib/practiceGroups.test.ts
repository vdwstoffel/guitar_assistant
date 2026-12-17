import { describe, expect, it } from "vitest";
import { groupPracticeItems } from "./practiceGroups";

interface Item {
  id: string;
  bookId: string | null;
  isRevisit: boolean;
  done: boolean;
}

const item = (id: string, bookId: string | null, over: Partial<Item> = {}): Item => ({
  id, bookId, isRevisit: false, done: false, ...over,
});

/** Each group as [label, item ids]; Other is labelled "other". */
const group = (items: Item[], bookIds: string[]) =>
  groupPracticeItems(items, bookIds.map((id) => ({ id })), (i) => i.done).map((g) => [
    g.kind === "book" ? g.book.id : "other",
    g.items.map((i) => i.id),
  ]);
const order = (items: Item[], bookIds: string[]) => group(items, bookIds).map(([label]) => label);

describe("groupPracticeItems", () => {
  it("puts each song under its book, keeping the day's order", () => {
    expect(group([item("a1", "A"), item("b1", "B"), item("a2", "A")], ["A", "B"])).toEqual([
      ["A", ["a1", "a2"]],
      ["B", ["b1"]],
    ]);
  });

  it("orders books by their first song still to do today", () => {
    expect(order([item("b1", "B"), item("a1", "A")], ["A", "B"])).toEqual(["B", "A"]);
  });

  it("ranks a book by a song still to do, not one already done today", () => {
    const items = [item("a-done", "A", { done: true }), item("b1", "B"), item("a1", "A")];
    expect(order(items, ["A", "B"])).toEqual(["B", "A"]);
  });

  it("puts books with nothing on the list after the active ones, then books done for today", () => {
    const items = [item("a1", "A"), item("c-done", "C", { done: true })];
    expect(group(items, ["C", "E2", "A", "E1"])).toEqual([
      ["A", ["a1"]],
      ["E2", []],
      ["E1", []],
      ["C", ["c-done"]],
    ]);
  });

  it("leaves out revisit picks, which Home lists in its own card", () => {
    const items = [item("r", "A", { isRevisit: true }), item("r2", null, { isRevisit: true }), item("a1", "A")];
    expect(group(items, ["A"])).toEqual([["A", ["a1"]]]);
  });

  it("sends items with no book, or a book not listed, to Other in the day's order", () => {
    expect(group([item("jam", null), item("x", "Gone"), item("yt", null)], ["A"])).toEqual([
      ["other", ["jam", "x", "yt"]],
      ["A", []],
    ]);
  });

  it("keeps an unplayed jam track above books already done for today", () => {
    const items = [item("jam", null), item("a-done", "A", { done: true })];
    expect(order(items, ["A"])).toEqual(["other", "A"]);
  });

  it("sinks Other below active books once all of it is done today", () => {
    const items = [item("a1", "A"), item("jam", null, { done: true })];
    expect(order(items, ["A"])).toEqual(["A", "other"]);
  });

  it("leaves Other out when nothing belongs in it", () => {
    expect(order([item("a1", "A")], ["A"])).toEqual(["A"]);
  });
});
