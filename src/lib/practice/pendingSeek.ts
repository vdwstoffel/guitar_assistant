/**
 * A tab-book row's 🔊 loads its recording and plays it from the exercise's
 * marker. The player's seek function only works for the recording it was
 * reported for, and only once that recording has loaded — so the seek waits
 * for it unless it is in hand already. Pure, so the rules are host-tested;
 * page.tsx keeps the state in a ref and does the seeking.
 */

/** Where 🔊 wants the book and the recording: that exercise's marker and page. */
export interface ListenTarget {
  trackId: string;
  time: number;
  /** The exercise's page (the tab's, else its recording's); null leaves the book as the recording sets it. */
  page: number | null;
}

export interface SeekState {
  /** The recording the player's seek function in hand belongs to; null while one loads, or for none. */
  readyTrackId: string | null;
  /** A 🔊 waiting for its recording to finish loading. */
  pending: ListenTarget | null;
  /** The exercise's page a 🔊 turned the book to, kept while its recording is the current one. */
  listenPage: { trackId: string; page: number } | null;
}

export const NO_SEEK: SeekState = { readyTrackId: null, pending: null, listenPage: null };

/**
 * What to do with the seek function in hand: go to `time`, and start the
 * recording there when `play` — what 🔊 does. A recording loaded any other
 * way is never moved or started from here.
 */
export interface SeekAction {
  time: number;
  play: boolean;
}

const playFrom = (target: ListenTarget): SeekAction => ({ time: target.time, play: true });

/** 🔊: play from the marker now when the seek function in hand is that recording's, else wait for it to load. */
export function listen(state: SeekState, target: ListenTarget): { state: SeekState; seek: SeekAction | null } {
  const listenPage = target.page !== null ? { trackId: target.trackId, page: target.page } : null;
  if (state.readyTrackId === target.trackId) return { state: { ...state, pending: null, listenPage }, seek: playFrom(target) };
  return { state: { ...state, pending: target, listenPage }, seek: null };
}

/** The loaded recording (null: a jam track, or none) reported its seek function: apply a wait for it. */
export function seekReady(state: SeekState, loadedTrackId: string | null): { state: SeekState; seek: SeekAction | null } {
  const seek = state.pending && state.pending.trackId === loadedTrackId ? playFrom(state.pending) : null;
  return { state: { ...state, readyTrackId: loadedTrackId, pending: null }, seek };
}

/**
 * Another recording (or a video, or nothing) is now the current one. The
 * seek function in hand was the last one's; a wait for any recording but
 * this one is dropped, so it can't fire on some later load of it.
 */
export function trackChanged(state: SeekState, currentTrackId: string | null): SeekState {
  const pending = state.pending && state.pending.trackId === currentTrackId ? state.pending : null;
  const listenPage = state.listenPage && state.listenPage.trackId === currentTrackId ? state.listenPage : null;
  return { readyTrackId: null, pending, listenPage };
}

/**
 * The page to open the book at whenever a recording is (re)applied — on
 * selection, and again when its book is refetched: after a 🔊, the
 * exercise's page while that recording is the current one; otherwise the
 * recording's own, as for any row click.
 */
export function pageFor(state: SeekState, trackId: string, trackPage: number | null): number | null {
  return state.listenPage && state.listenPage.trackId === trackId ? state.listenPage.page : trackPage;
}
