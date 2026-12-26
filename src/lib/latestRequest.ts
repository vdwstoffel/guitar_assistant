/**
 * For clicks that each start a fetch: only the newest may land. Take a
 * ticket when the request starts, and check `isLatest()` once it returns —
 * a slow answer to an earlier click must not replace a later one.
 */
export function createLatestRequest(): () => { isLatest: () => boolean } {
  let latest = 0;
  return () => {
    const ticket = ++latest;
    return { isLatest: () => ticket === latest };
  };
}
