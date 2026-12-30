/**
 * The Guitar Pro player shows tab and nothing else: notation isn't read
 * here, and the tab editor has always drawn tab only. A Guitar Pro file
 * saves its own choice per part (both staves, tab only, notation only), so
 * one song opened with notation stacked over the tab and another without;
 * this overrides whatever the file chose.
 *
 * A part with no strings — the drum kit, a piano or synth part — has no tab
 * to draw, so it keeps standard notation. Leaving such a staff with nothing
 * shown would give alphaTab no renderer for it, and the layout crashes on
 * a staff group with no staves (see tabscore/tuningGuard.ts).
 */

/** The slice of an alphaTab Staff this touches. */
export interface DisplayStaff {
  isPercussion: boolean;
  tuning: readonly number[];
  showStandardNotation: boolean;
  showTablature: boolean;
  showSlash: boolean;
  showNumbered: boolean;
}

export function showTabOnly(tracks: readonly { staves: readonly DisplayStaff[] }[] | null | undefined): void {
  for (const track of tracks ?? []) {
    for (const staff of track.staves) {
      if (staff.isPercussion || staff.tuning.length === 0) {
        staff.showStandardNotation = true;
        continue;
      }
      staff.showStandardNotation = false;
      staff.showTablature = true;
      staff.showSlash = false;
      staff.showNumbered = false;
    }
  }
}
