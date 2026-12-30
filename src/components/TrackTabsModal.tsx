"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import type { TrackTab, GpSong } from "@/types";
import { isVideoOwner, tabOwnerTempo, tabOwnerTitle, type TabOwner } from "@/lib/tabOwner";
import { trackTabRows, type TrackTabRow } from "@/lib/gp/trackTabRows";
import TabEditor from "./tabs/TabEditor";
import { useTabPlayTracker } from "@/hooks/useTabPlayTracker";
import GpSongPlayer from "./gp/GpSongPlayer";
import { emptyTabTex } from "@/lib/tabscore/emptyTab";
import TabSpeedPill from "./TabSpeedPill";
import { linkedTrackSpeed } from "@/lib/speedLink";

// A minimal but valid AlphaTex document for a freshly-created tab: a tempo
// header, the track separator, and one bar of rests. parseTex (see
// @/lib/tabscore/parse) rejects an empty string outright, so a brand new tab
// needs something parseable rather than nothing at all. Actual notation is
// then written in via the canvas tab editor this modal opens on Practice.

interface TrackTabsModalProps {
  /**
   * The owner sits in a tab book: its scored tab plays with the click and
   * count-in on, and playing it counts as that exercise's play. (Every
   * scored tab records its own play either way.)
   */
  tabBook?: boolean;
  /** The exercise whose tabs these are: a lesson audio track or a lesson video. */
  owner: TabOwner;
  /** The Guitar Pro files imported onto this exercise. */
  gpSongs: GpSong[];
  onClose: () => void;
  /** Create a scored tab on `owner`; the page knows which routes that means. */
  onTabCreate: (
    name: string,
    alphatex: string | null,
    tempo: number
  ) => Promise<TrackTab>;
  onTabUpdate: (tabId: string, updates: Partial<TrackTab>) => Promise<void>;
  onTabDelete: (tabId: string) => Promise<void>;
  /** Import files onto this exercise; resolves to a failure message, or null. */
  onGpImport: (files: FileList) => Promise<string | null>;
  onGpDelete: (id: string) => void;
  onGpPatch: (id: string, patch: Partial<GpSong>) => void;
  /** An imported tab's saved sections changed; see GpSongPlayer. */
  onGpSectionsChange?: (id: string, sections: GpSong["sections"]) => void;
  /** Switch "link speed to tabs" on or off for this exercise. */
  onSpeedLinkChange: (linked: boolean) => void;
  /** A linked exercise's slowest tab changed: play its audio or video at `speed`. */
  onLinkedSpeed: (speed: number) => void;
  /**
   * Open straight into this row's practice dock, skipping the list (the
   * player's ♫ menu, or a tab picked on Home). Closing that dock then closes
   * the whole dialog: the user came for that one tab, not for the list.
   */
  initialPracticeId?: string | null;
  /**
   * Where the dock's side and width are remembered, and the side it opens on
   * the first time. (Home shows tabs `inline` in its practice panel, so only
   * the docked window uses these.)
   */
  dockStorageKey?: string;
  defaultDock?: Dock;
  /**
   * Home: render in place, filling the practice panel like the book or the
   * video — no window over the page, no docking or resizing. The list and the
   * open tab both fill the container this is put in.
   */
  inline?: boolean;
  /**
   * Told which tab is open (null in the list) each time that changes, however
   * it was opened — Home's Next moves on from it. Pass a stable function.
   */
  onShownTabChange?: (tabId: string | null) => void;
}

// Where the editor sits relative to the page behind it. Tabs are written
// WHILE reading the book they come from, so the editor must not cover the
// PDF: the lessons page puts the track list on the left and the PDF on the
// right, which makes "left" the default that leaves the music visible.
type Dock = "left" | "right" | "full";
const DOCK_KEY = "tabEditorDock";
const WIDTH_KEY = "tabEditorDockWidth";

// Narrow enough that the toolbar still fits on a few rows, and never so wide
// that the PDF it exists to sit beside is squeezed out.
const MIN_WIDTH = 460;
const MIN_REMAINDER = 340;

function clampWidth(px: number): number {
  const max = Math.max(MIN_WIDTH, window.innerWidth - MIN_REMAINDER);
  return Math.min(max, Math.max(MIN_WIDTH, Math.round(px)));
}

function loadDock(key: string, fallback: Dock): Dock {
  try {
    const stored = localStorage.getItem(key);
    if (stored === "left" || stored === "right" || stored === "full") return stored;
  } catch {
    // Private windows and blocked site data both throw here; the default is
    // perfectly usable, so there is nothing to report.
  }
  return fallback;
}

// A fraction of the page rather than a fixed split: the lessons page itself
// gives the PDF either half or two thirds depending on its fit mode, so no
// one constant leaves the music visible in both. The edge is draggable for
// the same reason.
function loadWidth(key: string): number {
  try {
    const stored = Number(localStorage.getItem(key));
    if (Number.isFinite(stored) && stored > 0) return clampWidth(stored);
  } catch {
    /* fall through to the default */
  }
  return clampWidth(window.innerWidth * 0.45);
}

export default function TrackTabsModal({
  owner,
  gpSongs,
  onClose,
  onTabCreate,
  onTabUpdate,
  onTabDelete,
  onGpImport,
  onGpDelete,
  onGpPatch,
  onGpSectionsChange,
  onSpeedLinkChange,
  onLinkedSpeed,
  initialPracticeId = null,
  dockStorageKey = DOCK_KEY,
  defaultDock = "left",
  inline = false,
  onShownTabChange,
  tabBook = false,
}: TrackTabsModalProps) {
  const [tabs, setTabs] = useState<TrackTab[]>(owner.tabs ?? []);
  const ownerTitle = tabOwnerTitle(owner);
  const ownerTempo = tabOwnerTempo(owner);
  // What the speed link moves: the recording, or the video.
  const media = isVideoOwner(owner) ? "video" : "audio";
  // Imports are not copied into local state the way scored tabs are: they
  // live in page.tsx, which owns every GpSong in the app, so an import or a
  // delete refreshes them there and arrives back as a prop.
  const rows = useMemo(() => trackTabRows(tabs, gpSongs), [tabs, gpSongs]);

  // "Link speed to tabs": the recording (or video) follows the slowest row. The
  // rows are the freshest copy of the tabs anywhere on the page — the editor
  // and the player both save through this list — so the value is derived
  // here and pushed out whenever it moves, which is what makes the audio
  // change while a tab's speed is being changed. The server applies the same
  // rule on every tab save, so this only has to update what is on screen.
  const linked = !!owner.linkSpeedToTabs;
  const linkedSpeed = useMemo(() => linkedTrackSpeed(rows.map((r) => r.speed)), [rows]);
  const onLinkedSpeedRef = useRef(onLinkedSpeed);
  useEffect(() => {
    onLinkedSpeedRef.current = onLinkedSpeed;
  });
  // Only when it moves — a tab's speed edited, a tab added or removed, the
  // link switched on — never just because the list opened: a speed set by
  // hand in the player lasts until reload, and opening a tab to read along
  // must not snap it back.
  const lastLinkRef = useRef<{ linked: boolean; speed: number | null } | null>(null);
  useEffect(() => {
    const prev = lastLinkRef.current;
    lastLinkRef.current = { linked, speed: linkedSpeed };
    if (!prev || !linked || linkedSpeed === null) return;
    if (!prev.linked || prev.speed !== linkedSpeed) onLinkedSpeedRef.current(linkedSpeed);
  }, [linked, linkedSpeed]);
  // The id, not the row: a row is a snapshot built from props, and the
  // player writes back through onGpPatch, so holding the object would pin
  // the dock to the state it opened in — the part and speed it reverted to
  // on every re-dock before this.
  const [practiceId, setPracticeId] = useState<string | null>(initialPracticeId);
  // A second pick from the ♫ menu while this dialog is already open. The
  // editor is keyed on the row, so the open one unmounts (flushing its save)
  // and the picked one mounts.
  useEffect(() => {
    if (initialPracticeId) setPracticeId(initialPracticeId);
  }, [initialPracticeId]);
  const closePractice = () => (initialPracticeId ? onClose() : setPracticeId(null));
  useEffect(() => {
    onShownTabChange?.(practiceId);
  }, [practiceId, onShownTabChange]);
  const practiceRow = useMemo<TrackTabRow | null>(
    () => rows.find((r) => r.id === practiceId) ?? null,
    [rows, practiceId],
  );
  // Records that the open scored tab was played, on the tab itself, so Home
  // can strike its chip. Only in a tab book does that also count as the row
  // (the tab IS the row there); elsewhere the song's own play is untouched.
  const onTabPlayingChange = useTabPlayTracker(practiceRow?.kind === "alphatex" ? practiceRow.id : null);
  // Read on mount rather than in the initialiser: this component renders on
  // the server too, where localStorage does not exist.
  const widthStorageKey = dockStorageKey === DOCK_KEY ? WIDTH_KEY : `${dockStorageKey}Width`;
  const [dock, setDock] = useState<Dock>(defaultDock);
  const [dockWidth, setDockWidth] = useState(640);
  useEffect(() => {
    setDock(loadDock(dockStorageKey, defaultDock));
    setDockWidth(loadWidth(widthStorageKey));
  }, [dockStorageKey, defaultDock, widthStorageKey]);

  // alphaTab lays a score out on window resize, not on container resize, so
  // a docked panel that changes width leaves the staff at its old layout and
  // the SVG simply stretches. The drag handle below already does this on
  // pointer-up; this covers the ⇤ / ⤢ / ⇥ buttons. In an effect, so it runs
  // after the commit that applied the new width.
  useEffect(() => {
    window.dispatchEvent(new Event("resize"));
  }, [dock]);

  const chooseDock = (next: Dock) => {
    setDock(next);
    try {
      localStorage.setItem(dockStorageKey, next);
    } catch {
      /* the choice just will not survive a reload */
    }
  };

  // Drag the panel's inner edge to resize. Pointer capture rather than
  // window listeners, so the drag survives the cursor crossing the PDF
  // (or leaving the window) mid-gesture.
  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    const side = dock;

    const onMove = (ev: PointerEvent) => {
      setDockWidth(clampWidth(side === "left" ? ev.clientX : window.innerWidth - ev.clientX));
    };
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      setDockWidth((w) => {
        try {
          localStorage.setItem(widthStorageKey, String(w));
        } catch {
          /* the width just will not survive a reload */
        }
        return w;
      });
      // alphaTab lays the score out on window resize, not container resize,
      // so without this the staff keeps the width it was rendered at and
      // the SVG simply stretches to fit.
      window.dispatchEvent(new Event("resize"));
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  };

  // Add form state
  const [newName, setNewName] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const gpInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const handleImport = async (files: FileList) => {
    setIsImporting(true);
    setImportError(null);
    try {
      setImportError(await onGpImport(files));
    } finally {
      setIsImporting(false);
    }
  };

  const handleAdd = async () => {
    if (!newName.trim()) return;
    setIsAdding(true);
    try {
      const tab = await onTabCreate(newName.trim(), emptyTabTex(ownerTempo), ownerTempo);
      setTabs((prev) => [...prev, tab]);
      setNewName("");
      setShowAddForm(false);
    } finally {
      setIsAdding(false);
    }
  };

  const handleDelete = async (tabId: string) => {
    await onTabDelete(tabId);
    setTabs((prev) => prev.filter((t) => t.id !== tabId));
  };

  const handleSaveFromPlayer = async (tabId: string, updates: Partial<TrackTab>) => {
    await onTabUpdate(tabId, updates);
    // No need to touch the open row: it is derived from `tabs`.
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, ...updates } : t)));
  };

  return (
    <>
      {/* Hidden rather than unmounted while the editor is open, so the list's
          own state survives closing the editor. */}
      <div
        className={`${
          inline ? "h-full flex flex-col" : "fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
        } ${practiceRow ? "hidden" : ""}`}
        onClick={inline ? undefined : onClose}
      >
        <div
          className={
            inline
              ? "bg-gray-800 h-full w-full flex flex-col"
              : "bg-gray-800 rounded-xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl"
          }
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 shrink-0">
            <h2 className="text-white font-semibold">
              Guitar Tabs
              <span className="text-gray-400 font-normal text-sm ml-2">
                — {ownerTitle}
              </span>
            </h2>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-white text-lg leading-none"
            >
              ×
            </button>
          </div>

          {/* Tab list */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {rows.length === 0 && !showAddForm && (
              <div className="text-gray-500 text-sm text-center py-6">
                No tabs yet. Score one, or import a Guitar Pro file.
              </div>
            )}
            {rows.map((row) => (
              <div
                key={row.id}
                className="flex items-center gap-2 bg-gray-700 rounded-lg px-3 py-2"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {row.kind === "gp" && (
                      <span
                        title="An imported Guitar Pro file — read-only, plays every instrument"
                        className="shrink-0 px-1.5 py-0.5 text-[10px] rounded bg-purple-900 text-purple-200 border border-purple-700"
                      >
                        GP
                      </span>
                    )}
                    <div className="text-white text-sm font-medium truncate">{row.name}</div>
                  </div>
                  <div className="text-gray-400 text-xs">{row.subtitle}</div>
                </div>
                <TabSpeedPill speed={row.speed} />
                <button
                  onClick={() => setPracticeId(row.id)}
                  className="px-3 py-1 text-xs rounded bg-green-700 hover:bg-green-600 text-white shrink-0"
                >
                  Practice
                </button>
                <button
                  onClick={() => {
                    // An import's ✕ reaches the disk, so it asks first —
                    // the same sentence the Jam Tracks list uses for the
                    // same action. A scored tab lives only in the database.
                    if (row.kind !== "gp") {
                      handleDelete(row.id);
                    } else if (confirm(`Delete "${row.name}"? This removes the file too.`)) {
                      if (practiceId === row.id) setPracticeId(null);
                      onGpDelete(row.id);
                    }
                  }}
                  className="px-2 py-1 text-xs rounded bg-gray-600 hover:bg-red-700 text-gray-300 hover:text-white shrink-0"
                  title={row.kind === "gp" ? "Delete this import" : "Delete tab"}
                >
                  ✕
                </button>
              </div>
            ))}

            {/* Add form */}
            {showAddForm && (
              <div className="bg-gray-700 rounded-lg p-4 space-y-4">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Tab name</label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Tricky lick bar 12"
                    className="w-full bg-gray-600 text-white text-sm rounded px-3 py-2 border border-gray-500 focus:border-blue-500 focus:outline-none"
                    autoFocus
                  />
                </div>

                <p className="text-xs text-gray-500">
                  This creates an empty tab. Open it with Practice to write the notation.
                </p>

                <div className="flex gap-2">
                  <button
                    onClick={handleAdd}
                    disabled={isAdding || !newName.trim()}
                    className="px-4 py-1.5 text-sm rounded bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
                  >
                    {isAdding ? "Adding..." : "Add Tab"}
                  </button>
                  <button
                    onClick={() => {
                      setShowAddForm(false);
                      setNewName("");
                    }}
                    className="px-4 py-1.5 text-sm rounded bg-gray-600 hover:bg-gray-500 text-gray-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer: the two ways a tab gets here — write one, or import one. */}
          {!showAddForm && (
            <div className="px-4 py-3 border-t border-gray-700 shrink-0">
              {/* Off with no tabs (nothing to follow), but a linked track
                  whose last tab went can still be switched off. */}
              <label
                className={`flex items-start gap-2 mb-3 ${
                  rows.length === 0 && !linked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={linked}
                  disabled={rows.length === 0 && !linked}
                  onChange={(e) => onSpeedLinkChange(e.target.checked)}
                  className="mt-0.5 accent-green-600"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-gray-200">🔗 Link {media} speed to tabs</span>
                  <span className="block text-xs text-gray-500">
                    {linked && linkedSpeed !== null
                      ? `The ${media === "video" ? "video" : "recording"} plays at your slowest tab's speed — now ${linkedSpeed}%. Changing the ${media} speed yourself lasts until you reload.`
                      : `Plays the ${media === "video" ? "video" : "recording"} at your slowest tab's speed (max 100%).`}
                  </span>
                </span>
              </label>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowAddForm(true)}
                  className="flex-1 py-2 text-sm rounded bg-gray-700 hover:bg-gray-600 text-gray-300 border border-dashed border-gray-600"
                >
                  ✎ Score one
                </button>
                <button
                  onClick={() => gpInputRef.current?.click()}
                  disabled={isImporting}
                  title="Read-only, and every instrument in the file plays"
                  className="flex-1 py-2 text-sm rounded bg-gray-700 hover:bg-gray-600 text-gray-300 border border-dashed border-gray-600 disabled:opacity-50"
                >
                  {isImporting ? "Importing…" : "🎼 Import Guitar Pro"}
                </button>
              </div>
              {importError && (
                <p className="mt-2 text-xs text-red-400 whitespace-pre-line">{importError}</p>
              )}
              <input
                ref={gpInputRef}
                type="file"
                multiple
                accept=".gp,.gp3,.gp4,.gp5,.gpx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleImport(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/*
        A docked panel, not a centred dialog over a dimmed page: a tab is
        written while reading the book it comes from, and a full-screen
        overlay hid exactly the music being transcribed. Nothing dims, and
        there is no click-outside-to-close, so the PDF beside it stays
        readable AND scrollable while typing.
      */}
      {practiceRow && (
        <div
          className={
            inline
              ? "h-full flex flex-col bg-gray-800"
              : `fixed inset-y-0 z-60 flex flex-col bg-gray-800 shadow-2xl ${
                  dock === "full"
                    ? "inset-x-0"
                    : dock === "left"
                      ? "left-0 border-r border-gray-600"
                      : "right-0 border-l border-gray-600"
                }`
          }
          style={inline || dock === "full" ? undefined : { width: dockWidth }}
        >
          {!inline && dock !== "full" && (
            <div
              onPointerDown={startResize}
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize the editor"
              className={`absolute inset-y-0 w-1.5 cursor-col-resize bg-transparent hover:bg-blue-500/50 ${
                dock === "left" ? "right-0" : "left-0"
              }`}
            />
          )}
            <div className="flex items-center justify-between gap-2 px-4 py-2 border-b border-gray-700 shrink-0">
              <h2 className="text-white font-semibold truncate min-w-0">
                {practiceRow.name}
                <span className="ml-2 text-xs font-normal text-gray-400">{ownerTitle}</span>
              </h2>
              <div className="flex items-center gap-1 shrink-0">
                {!inline && (
                  [
                    ["left", "⇤", "Dock left (keeps the PDF visible)"],
                    ["full", "⤢", "Use the whole window"],
                    ["right", "⇥", "Dock right"],
                  ] as const
                ).map(([value, glyph, title]) => (
                  <button
                    key={value}
                    onClick={() => chooseDock(value)}
                    title={title}
                    aria-label={title}
                    aria-pressed={dock === value}
                    className={`px-2 py-1 text-xs rounded border ${
                      dock === value
                        ? "bg-gray-500 border-gray-400 text-white"
                        : "bg-gray-700 border-gray-600 text-gray-300 hover:bg-gray-600 hover:text-white"
                    }`}
                  >
                    {glyph}
                  </button>
                ))}
                <button
                  onClick={closePractice}
                  className="ml-1 px-3 py-1 text-xs rounded bg-gray-700 hover:bg-gray-600 text-gray-300"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 p-3">
              {practiceRow.kind === "alphatex" ? (
                <TabEditor
                  // Remounts when the panel is re-docked, so alphaTab measures
                  // the new width instead of keeping the old one's layout.
                  key={`${practiceRow.id}:${dock}`}
                  initialTex={
                    practiceRow.tab.alphatex && practiceRow.tab.alphatex.trim() !== ""
                      ? practiceRow.tab.alphatex
                      : emptyTabTex(ownerTempo)
                  }
                  initialSpeed={practiceRow.tab.playbackSpeed}
                  // Practice first: the source pane is one click away.
                  initialShowSource={false}
                  onSave={(patch) => handleSaveFromPlayer(practiceRow.id, patch)}
                  mixScope={tabBook ? "exercise" : "song"}
                  onPlayingChange={onTabPlayingChange}
                />
              ) : (
                <GpSongPlayer
                  // Keyed on the song ALONE, unlike the editor above. The
                  // player owns its saved sections, and a remount would drop
                  // the ones added since it opened — re-saving one then makes
                  // a duplicate. The effect on `dock` re-measures instead.
                  key={practiceRow.id}
                  song={practiceRow.song}
                  onUpdate={(patch) => onGpPatch(practiceRow.id, patch)}
                  onSectionsChange={(sections) => onGpSectionsChange?.(practiceRow.id, sections)}
                />
              )}
            </div>
        </div>
      )}
    </>
  );
}
