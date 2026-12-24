/**
 * Which lesson video belongs to the book page being read — for the
 * Book | Video switch over the book pane. Every lesson video records the PDF
 * page its exercise is printed on, so "Video" can open the one you are
 * reading about without picking it in the list first.
 */

type PageVideo = { id: string; pdfPage: number | null; sortOrder: number };

/** The videos printed on this page, in book order. */
export function videosOnPage<T extends PageVideo>(videos: readonly T[], page: number | null): T[] {
  if (page === null) return [];
  return videos.filter((v) => v.pdfPage === page).sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * The video "Video" opens while `page` is on screen:
 * 1. one printed on this page — the selected one if it is among them, else
 *    the first in book order;
 * 2. on a page without videos, the selected video (you were watching it);
 * 3. else the last video printed before this page: the exercise being read
 *    most likely began there.
 * Null when there is none of these.
 */
export function videoForPage<T extends PageVideo>(
  videos: readonly T[],
  page: number | null,
  selectedId: string | null,
): T | null {
  const onPage = videosOnPage(videos, page);
  if (onPage.length > 0) return onPage.find((v) => v.id === selectedId) ?? onPage[0];

  const selected = videos.find((v) => v.id === selectedId);
  if (selected) return selected;
  if (page === null) return null;

  let best: T | null = null;
  for (const v of videos) {
    if (v.pdfPage === null || v.pdfPage >= page) continue;
    if (
      !best ||
      v.pdfPage > (best.pdfPage as number) ||
      (v.pdfPage === best.pdfPage && v.sortOrder > best.sortOrder)
    ) {
      best = v;
    }
  }
  return best;
}
