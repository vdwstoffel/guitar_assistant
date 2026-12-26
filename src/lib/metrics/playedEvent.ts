/**
 * Announced on `window` each time a play is recorded (POST /api/metrics/played
 * succeeded), so a list showing "played today" — Home's — can refresh at
 * once instead of waiting for its next fetch.
 */
export const PRACTICE_PLAYED_EVENT = "practicePlayed";

export function announcePlayed(): void {
  window.dispatchEvent(new Event(PRACTICE_PLAYED_EVENT));
}
