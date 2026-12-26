/**
 * Home's Mark complete and Start: send the request, then refresh. The list is
 * refreshed even when the server refuses (a 404 means the exercise is gone,
 * and the refresh drops its row) — then the failure is thrown, so the
 * button can say it didn't save.
 */
export async function runHomeAction(post: () => Promise<Response>, refresh: () => Promise<void> | void): Promise<void> {
  const res = await post();
  await refresh();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
