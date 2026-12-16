/**
 * Tab notes: a quick sketch of what was played on a riff part, with no timing
 * at all. Rows of slots; a slot holds one short text per string (the fret,
 * maybe with marks like "7p5" or "12b") or is a bar line that only splits the
 * sketch up visually. It never plays and never touches the part's real tab.
 *
 * Everything here is pure: the strip on the riff page keeps a SketchState and
 * feeds keystrokes through `applySketchKey`.
 */

export type SketchSlot = { kind: "notes"; notes: string[] } | { kind: "bar" };

export interface TabSketch {
  v: 1;
  rows: SketchSlot[][];
}

/** `string` 0 is the top line (the highest string). */
export interface SketchCursor {
  row: number;
  slot: number;
  string: number;
}

export interface SketchState {
  sketch: TabSketch;
  cursor: SketchCursor;
}

export type SketchKey = "up" | "down" | "left" | "right" | "backspace" | "enter" | "bar" | { char: string };

/** Longest text one string can hold in one slot ("12b14" fits). */
export const MAX_CELL = 6;
/** Largest stored sketch the API accepts. */
export const MAX_SKETCH_JSON = 200_000;

const emptySlot = (strings: number): SketchSlot => ({ kind: "notes", notes: Array<string>(strings).fill("") });

export function emptySketch(strings: number): TabSketch {
  return { v: 1, rows: [[emptySlot(strings)]] };
}

/** One printable ASCII character that can go in a cell (space and `|` have their own jobs). */
const isCellChar = (c: string) => /^[!-~]$/.test(c) && c !== "|";

/** A stored sketch, made safe for a part with this many strings; anything unreadable is an empty sketch. */
export function parseSketch(text: string | null, strings: number): TabSketch {
  if (!text) return emptySketch(strings);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return emptySketch(strings);
  }
  const rawRows = (data as { rows?: unknown })?.rows;
  if (!Array.isArray(rawRows) || rawRows.length === 0) return emptySketch(strings);
  const rows = rawRows.map((rawRow): SketchSlot[] => {
    const slots = (Array.isArray(rawRow) ? rawRow : [])
      .map((raw): SketchSlot | null => {
        const kind = (raw as { kind?: unknown })?.kind;
        if (kind === "bar") return { kind: "bar" };
        if (kind !== "notes") return null;
        const rawNotes = (raw as { notes?: unknown }).notes;
        const notes = Array.from({ length: strings }, (_, i) => {
          const n = Array.isArray(rawNotes) ? rawNotes[i] : undefined;
          return typeof n === "string" ? n.slice(0, MAX_CELL) : "";
        });
        return { kind: "notes", notes };
      })
      .filter((s): s is SketchSlot => s !== null);
    return slots.length ? slots : [emptySlot(strings)];
  });
  return { v: 1, rows };
}

/** JSON for storage, or null when nothing has been written (no note text, no bar line). */
export function serializeSketch(sketch: TabSketch): string | null {
  const written = sketch.rows.some((row) =>
    row.some((slot) => slot.kind === "bar" || slot.notes.some((n) => n !== "")),
  );
  return written ? JSON.stringify(sketch) : null;
}

function withRows(state: SketchState, rows: SketchSlot[][], cursor: SketchCursor): SketchState {
  return { sketch: { ...state.sketch, rows }, cursor };
}

function moveLeft(state: SketchState): SketchState {
  const { row, slot } = state.cursor;
  if (slot > 0) return { ...state, cursor: { ...state.cursor, slot: slot - 1 } };
  if (row > 0) return { ...state, cursor: { ...state.cursor, row: row - 1, slot: state.sketch.rows[row - 1].length - 1 } };
  return state;
}

/** The sketch after one keystroke. Pure: the input state is never changed. */
export function applySketchKey(state: SketchState, key: SketchKey, strings: number): SketchState {
  const { sketch, cursor } = state;
  const rows = sketch.rows;
  const row = rows[cursor.row];
  const slot = row[cursor.slot];
  const replaceRow = (next: SketchSlot[]) => rows.map((r, i) => (i === cursor.row ? next : r));

  if (typeof key === "object") {
    if (!isCellChar(key.char)) return state;
    if (slot.kind === "bar") {
      // Typing on a bar line starts a new slot just after it.
      const fresh = emptySlot(strings) as { kind: "notes"; notes: string[] };
      fresh.notes[cursor.string] = key.char;
      const next = [...row.slice(0, cursor.slot + 1), fresh, ...row.slice(cursor.slot + 1)];
      return withRows(state, replaceRow(next), { ...cursor, slot: cursor.slot + 1 });
    }
    const current = slot.notes[cursor.string];
    if (current.length >= MAX_CELL) return state;
    const notes = slot.notes.map((n, i) => (i === cursor.string ? n + key.char : n));
    return withRows(state, replaceRow(row.map((s, i) => (i === cursor.slot ? { kind: "notes", notes } : s))), cursor);
  }

  switch (key) {
    case "up":
      return { ...state, cursor: { ...cursor, string: Math.max(0, cursor.string - 1) } };
    case "down":
      return { ...state, cursor: { ...cursor, string: Math.min(strings - 1, cursor.string + 1) } };
    case "left":
      return moveLeft(state);
    case "right": {
      if (cursor.slot + 1 < row.length) return { ...state, cursor: { ...cursor, slot: cursor.slot + 1 } };
      return withRows(state, replaceRow([...row, emptySlot(strings)]), { ...cursor, slot: cursor.slot + 1 });
    }
    case "backspace": {
      if (slot.kind === "bar") {
        const next = row.filter((_, i) => i !== cursor.slot);
        const kept = next.length ? next : [emptySlot(strings)];
        return withRows(state, replaceRow(kept), { ...cursor, slot: Math.max(0, cursor.slot - 1) });
      }
      const current = slot.notes[cursor.string];
      if (current !== "") {
        const notes = slot.notes.map((n, i) => (i === cursor.string ? n.slice(0, -1) : n));
        return withRows(state, replaceRow(row.map((s, i) => (i === cursor.slot ? { kind: "notes", notes } : s))), cursor);
      }
      // An empty slot (a stray Space or →) goes, like empty space in text;
      // so does an empty row (a stray Enter). A cell beside notes on other
      // strings only moves left: those notes stay.
      if (slot.notes.every((n) => n === "")) {
        if (row.length > 1) {
          const next = row.filter((_, i) => i !== cursor.slot);
          return withRows(state, replaceRow(next), { ...cursor, slot: Math.max(0, cursor.slot - 1) });
        }
        if (cursor.row > 0) {
          const next = rows.filter((_, i) => i !== cursor.row);
          return withRows(state, next, { row: cursor.row - 1, slot: rows[cursor.row - 1].length - 1, string: cursor.string });
        }
      }
      return moveLeft(state);
    }
    case "enter": {
      const next = [...rows.slice(0, cursor.row + 1), [emptySlot(strings)], ...rows.slice(cursor.row + 1)];
      return withRows(state, next, { row: cursor.row + 1, slot: 0, string: cursor.string });
    }
    case "bar": {
      const next = [...row.slice(0, cursor.slot + 1), { kind: "bar" } as SketchSlot, emptySlot(strings), ...row.slice(cursor.slot + 1)];
      return withRows(state, replaceRow(next), { ...cursor, slot: cursor.slot + 2 });
    }
  }
}

const KEYS: Record<string, SketchKey> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  " ": "right",
  Backspace: "backspace",
  Enter: "enter",
  "|": "bar",
};

/** A printable ASCII symbol (not a letter or digit). */
const isSymbol = (k: string) => /^[!-~]$/.test(k) && !/^[A-Za-z0-9]$/.test(k);

/** The sketch key for a keydown, or null for anything the strip leaves alone (shortcuts, Tab, Escape…). */
export function sketchKeyFor(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): SketchKey | null {
  if (e.metaKey) return null;
  if (e.ctrlKey || e.altKey) {
    // European layouts type `|`, `\` and `~` with AltGr, which Windows reports
    // as Ctrl+Alt, or with Option (Alt) on a Mac. A symbol produced that way
    // is typing; Ctrl+letter, Alt+digit and the like stay shortcuts.
    if (!(e.altKey && isSymbol(e.key))) return null;
  }
  if (KEYS[e.key]) return KEYS[e.key];
  return e.key.length === 1 ? { char: e.key } : null;
}

/** The sketch as plain text tab ("e|-5--12--|"), rows separated by a blank line. */
export function sketchToText(sketch: TabSketch, labels: string[]): string {
  const width = Math.max(...labels.map((l) => l.length));
  return sketch.rows
    .map((row) =>
      labels
        .map((label, s) => {
          const body = row
            .map((slot) => {
              if (slot.kind === "bar") return "|";
              const w = Math.max(1, ...slot.notes.map((n) => n.length));
              return "-" + slot.notes[s].padEnd(w, "-") + "-";
            })
            .join("");
          return `${label.padEnd(width)}|${body}|`;
        })
        .join("\n"),
    )
    .join("\n\n");
}
