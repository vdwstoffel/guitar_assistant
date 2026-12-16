import { describe, expect, test } from "vitest";
import {
  applySketchKey,
  emptySketch,
  parseSketch,
  serializeSketch,
  sketchKeyFor,
  sketchToText,
  type SketchKey,
  type SketchState,
} from "./tabSketch";

const S = 6;
const at = (row: number, slot: number, string: number) => ({ row, slot, string });
const start = (): SketchState => ({ sketch: emptySketch(S), cursor: at(0, 0, 0) });
const press = (s: SketchState, ...keys: SketchKey[]) => keys.reduce((st, k) => applySketchKey(st, k, S), s);
const notesOf = (s: SketchState, row: number, slot: number) => (s.sketch.rows[row][slot] as { notes: string[] }).notes;

describe("applySketchKey", () => {
  test("digits stay in one slot; right moves on and grows the row", () => {
    const s = press(start(), "down", "down", "down", { char: "1" }, { char: "2" }, "right", { char: "5" });
    expect(s.sketch.rows[0]).toEqual([
      { kind: "notes", notes: ["", "", "", "12", "", ""] },
      { kind: "notes", notes: ["", "", "", "5", "", ""] },
    ]);
    expect(s.cursor).toEqual(at(0, 1, 3));
  });

  test("up/down stop at the edges", () => {
    expect(press(start(), "up").cursor.string).toBe(0);
    expect(press(start(), "down", "down", "down", "down", "down", "down", "down").cursor.string).toBe(5);
  });

  test("a cell holds at most MAX_CELL characters", () => {
    const s = press(start(), ...Array<SketchKey>(9).fill({ char: "7" }));
    expect(notesOf(s, 0, 0)[0]).toBe("777777");
  });

  test("space and the bar sign are not cell characters", () => {
    const s = press(start(), { char: " " }, { char: "|" });
    expect(notesOf(s, 0, 0)[0]).toBe("");
    expect(s.sketch.rows[0]).toHaveLength(1);
  });

  test("backspace trims, then removes the slot it emptied and moves left", () => {
    const s = press(start(), { char: "5" }, "right", { char: "7" }, "backspace", "backspace");
    expect(s.cursor).toEqual(at(0, 0, 0));
    expect(s.sketch.rows[0]).toHaveLength(1);
  });

  test("backspace removes stray empty slots from a mistaken Space", () => {
    const s = press(start(), { char: "5" }, "right", "right", "right", "backspace", "backspace", "backspace");
    expect(s.sketch.rows[0]).toEqual([{ kind: "notes", notes: ["5", "", "", "", "", ""] }]);
    expect(s.cursor).toEqual(at(0, 0, 0));
  });

  test("backspace on an empty row's only slot removes the row", () => {
    const s = press(start(), { char: "5" }, "enter", "backspace");
    expect(s.sketch.rows).toHaveLength(1);
    expect(s.cursor).toEqual(at(0, 0, 0));
  });

  test("backspace on an empty cell of a chord only moves left (the other notes stay)", () => {
    const s = press(start(), { char: "5" }, "right", { char: "7" }, "down", "backspace");
    expect(s.cursor).toEqual(at(0, 0, 1));
    expect(notesOf(s, 0, 1)[0]).toBe("7");
  });

  test("backspace on the only empty row stays put", () => {
    expect(press(start(), "backspace").sketch).toEqual(emptySketch(S));
  });

  test("left from a row's first slot goes to the previous row's last slot", () => {
    const s = press(start(), "right", "right", "enter", "left");
    expect(s.cursor).toEqual(at(0, 2, 0));
  });

  test("left at the very start stays put", () => {
    expect(press(start(), "left").cursor).toEqual(at(0, 0, 0));
  });

  test("enter opens a new row after the current one, same string", () => {
    const s = press(start(), "down", "enter");
    expect(s.sketch.rows).toHaveLength(2);
    expect(s.cursor).toEqual(at(1, 0, 1));
  });

  test("bar inserts a bar and a fresh slot after the current slot", () => {
    const s = press(start(), { char: "3" }, "bar");
    expect(s.sketch.rows[0].map((x) => x.kind)).toEqual(["notes", "bar", "notes"]);
    expect(s.cursor).toEqual(at(0, 2, 0));
  });

  test("typing on a bar inserts a notes slot after it", () => {
    const s = press(start(), "bar", "left", { char: "9" });
    expect(s.sketch.rows[0].map((x) => x.kind)).toEqual(["notes", "bar", "notes", "notes"]);
    expect(s.cursor.slot).toBe(2);
    expect(notesOf(s, 0, 2)[0]).toBe("9");
  });

  test("backspace on a bar removes it", () => {
    const s = press(start(), "bar", "left", "backspace");
    expect(s.sketch.rows[0].map((x) => x.kind)).toEqual(["notes", "notes"]);
  });

  test("applySketchKey never mutates its input", () => {
    const s = start();
    const copy = structuredClone(s);
    press(s, { char: "5" }, "bar", "enter");
    expect(s).toEqual(copy);
  });
});

describe("parseSketch / serializeSketch", () => {
  test("round-trips and survives junk", () => {
    const s = press(start(), { char: "5" }, "bar", "enter", { char: "7" });
    expect(parseSketch(serializeSketch(s.sketch), S)).toEqual(s.sketch);
    expect(parseSketch(null, S)).toEqual(emptySketch(S));
    expect(parseSketch("{not json", S)).toEqual(emptySketch(S));
    expect(parseSketch('{"v":1,"rows":[]}', S)).toEqual(emptySketch(S));
    expect(parseSketch('{"v":1,"rows":[[{"kind":"notes","notes":["5",3]}]]}', 4)).toEqual({
      v: 1,
      rows: [[{ kind: "notes", notes: ["5", "", "", ""] }]],
    });
  });

  test("cuts cells to MAX_CELL and drops extra strings", () => {
    expect(parseSketch('{"v":1,"rows":[[{"kind":"notes","notes":["123456789","1","2","3","4","5","6"]}]]}', 4)).toEqual({
      v: 1,
      rows: [[{ kind: "notes", notes: ["123456", "1", "2", "3"] }]],
    });
  });

  test("an empty row gets one empty slot", () => {
    expect(parseSketch('{"v":1,"rows":[[],[{"kind":"bar"}]]}', 4)).toEqual({
      v: 1,
      rows: [[{ kind: "notes", notes: ["", "", "", ""] }], [{ kind: "bar" }]],
    });
  });

  test("serializeSketch is null for an empty sketch", () => {
    expect(serializeSketch(emptySketch(S))).toBeNull();
    expect(serializeSketch(press(start(), "right", "enter").sketch)).toBeNull();
  });
});

describe("sketchKeyFor", () => {
  const k = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) =>
    sketchKeyFor({ key, ctrlKey: false, metaKey: false, altKey: false, ...mods });

  test("maps keys and leaves shortcuts alone", () => {
    expect(k("ArrowUp")).toBe("up");
    expect(k("ArrowDown")).toBe("down");
    expect(k("ArrowLeft")).toBe("left");
    expect(k("ArrowRight")).toBe("right");
    expect(k(" ")).toBe("right");
    expect(k("Backspace")).toBe("backspace");
    expect(k("Enter")).toBe("enter");
    expect(k("|")).toBe("bar");
    expect(k("h")).toEqual({ char: "h" });
    expect(k("c", { ctrlKey: true })).toBeNull();
    expect(k("r", { metaKey: true })).toBeNull();
    expect(k("ArrowLeft", { altKey: true })).toBeNull();
    expect(k("Tab")).toBeNull();
    expect(k("Escape")).toBeNull();
  });

  test("symbols typed with AltGr (Windows: Ctrl+Alt) or Option (Mac) still type", () => {
    // Belgian/French AZERTY on Windows: AltGr+& gives "|", AltGr+= gives "~"
    expect(k("|", { ctrlKey: true, altKey: true })).toBe("bar");
    expect(k("~", { ctrlKey: true, altKey: true })).toEqual({ char: "~" });
    expect(k("\\", { ctrlKey: true, altKey: true })).toEqual({ char: "\\" });
    // Mac European layouts: Option+Shift+7 gives "\", Option+7 gives "|"
    expect(k("\\", { altKey: true })).toEqual({ char: "\\" });
    expect(k("|", { altKey: true })).toBe("bar");
    // but shortcuts on letters and digits stay shortcuts
    expect(k("a", { ctrlKey: true, altKey: true })).toBeNull();
    expect(k("5", { altKey: true })).toBeNull();
    expect(k("|", { ctrlKey: true })).toBeNull();
    expect(k("|", { metaKey: true, altKey: true })).toBeNull();
  });
});

describe("sketchToText", () => {
  test("lines up two-digit frets and bars", () => {
    const s = press(start(), "down", "down", "down", { char: "5" }, "right", { char: "1" }, { char: "2" },
      "up", { char: "7" }, { char: "p" }, { char: "5" }, "bar");
    expect(sketchToText(s.sketch, ["e", "B", "G", "D", "A", "E"])).toBe(
      ["e|--------|---|", "B|--------|---|", "G|----7p5-|---|", "D|-5--12--|---|", "A|--------|---|", "E|--------|---|"].join("\n"),
    );
  });

  test("pads labels and separates rows with a blank line", () => {
    const s = press({ sketch: emptySketch(4), cursor: at(0, 0, 0) }, { char: "3" });
    const two = applySketchKey(s, "enter", 4);
    expect(sketchToText(two.sketch, ["G", "Eb", "A", "E"])).toBe(
      ["G |-3-|", "Eb|---|", "A |---|", "E |---|", "", "G |---|", "Eb|---|", "A |---|", "E |---|"].join("\n"),
    );
  });
});
