import type { ReactNode } from "react";

interface PracticeLayoutProps {
  /** What to practise: the book's track list in Lessons, the In Progress list on Home. */
  list: ReactNode;
  /** The player dock under the list. */
  player: ReactNode;
  /** The book / video panel on the right; null gives the list the full width. */
  panel: ReactNode | null;
  listWidthClass: string;
  panelWidthClass: string;
  /** The full-width markers bar under both columns. */
  markersBar: ReactNode | null;
  footer?: ReactNode;
}

/**
 * The practice frame Lessons and Home share: list over player on the left,
 * the book or video on the right (xl screens and up), markers underneath.
 */
export default function PracticeLayout({
  list,
  player,
  panel,
  listWidthClass,
  panelWidthClass,
  markersBar,
  footer,
}: PracticeLayoutProps) {
  return (
    <>
      <div className="flex flex-col xl:flex-row flex-1 min-h-0">
        <div data-testid="practice-list" className={`w-full ${listWidthClass} flex flex-col min-w-0`}>
          <div className="flex-1 min-h-0">{list}</div>
          {player}
        </div>
        {panel !== null && (
          <div data-testid="practice-panel" className={`hidden xl:flex ${panelWidthClass} relative flex-col`}>
            {panel}
          </div>
        )}
      </div>
      {markersBar}
      {footer}
    </>
  );
}
