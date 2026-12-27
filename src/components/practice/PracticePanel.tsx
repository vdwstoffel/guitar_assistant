import type { ReactNode } from "react";
import PdfViewer from "@/components/PdfViewer";

interface PracticePanelProps {
  /** The Book | Video switch, drawn over the top-left corner. */
  switchBar: ReactNode | null;
  /** A tab, when one is open in the panel (Home); shown ahead of the video and the book. */
  tabView?: ReactNode | null;
  /** The lesson video, when it is the one on screen. */
  videoPlayer: ReactNode | null;
  pdf: {
    path: string;
    page: number;
    onPageChange: (page: number) => void;
    version: number;
    onFitToPageChange: (fitToPage: boolean) => void;
  } | null;
  /** The markers column beside the page in fit-to-page mode. */
  sidebar: ReactNode | null;
  emptyText: string;
  /** What to show instead of the hint when there is nothing else (Home: what's left today). */
  empty?: ReactNode | null;
}

/** The right-hand practice panel: a tab (Home), else the lesson video, else the book's page, else `empty` or a hint. */
export default function PracticePanel({ switchBar, tabView = null, videoPlayer, pdf, sidebar, emptyText, empty = null }: PracticePanelProps) {
  return (
    <>
      {switchBar}
      {tabView && (
        // Room at the top for the switch drawn over the corner.
        <div className="flex-1 min-h-0 overflow-hidden pt-11">{tabView}</div>
      )}
      {/* A lesson video keeps one place in the tree, only hidden while a tab
          covers it (the player pauses itself then), so it is never rebuilt
          and Video brings it back where it was. */}
      {videoPlayer ? (
        <div className={tabView ? "hidden" : "flex-1 overflow-hidden"}>{videoPlayer}</div>
      ) : tabView ? null : pdf ? (
        <div className="flex flex-1 min-h-0">
          <div className="flex-1 min-w-0">
            <PdfViewer
              pdfPath={pdf.path}
              currentPage={pdf.page}
              onPageChange={pdf.onPageChange}
              version={pdf.version}
              onFitToPageChange={pdf.onFitToPageChange}
            />
          </div>
          {sidebar && (
            <div className="w-64 border-l border-gray-700 bg-gray-900 flex flex-col overflow-hidden">{sidebar}</div>
          )}
        </div>
      ) : empty ? (
        empty
      ) : (
        <div className="h-full flex items-center justify-center bg-gray-900 text-gray-500">
          <div className="text-center">
            <svg className="w-16 h-16 mx-auto mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            <p className="text-lg">{emptyText}</p>
          </div>
        </div>
      )}
    </>
  );
}
