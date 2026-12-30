import TabChips from "@/components/tabs/TabChips";
import { rowTabs, todayRowLabel, type TodayRow } from "@/lib/homeSections";
import type { PracticeTabRef } from "@/lib/practiceTabs";
import { fromEmptySpace } from "./fromEmptySpace";
import RowTag from "./RowTag";

/**
 * Home's right side while nothing is loaded: the rows not done yet today, in
 * the list's order (lib/homeSections todayRows). A row stays until its
 * recording and every one of its tabs are played. One line per row — tag and
 * title, its chips (played ones struck through, wrapping in their own
 * column), then its book; the title is struck once the recording is played.
 * A click opens a row as its row in the list does, a chip opens that tab.
 * Once everything is done it says so.
 */
export default function LeftToday({
  rows,
  isDoneToday,
  onOpen,
  onOpenTab,
}: {
  rows: TodayRow[];
  isDoneToday: (lastPlayed: string | null) => boolean;
  onOpen: (row: TodayRow) => void;
  onOpenTab: (row: TodayRow, tab: PracticeTabRef) => void;
}) {
  const left = rows.filter((r) => !r.done);
  return (
    <div className="h-full overflow-y-auto bg-gray-900 flex">
      <div className="m-auto w-full max-w-5xl p-6">
        {left.length === 0 ? (
          <p className="text-center text-lg text-green-400">All played today</p>
        ) : (
          <>
            <h2 className="mb-3 text-center text-sm font-medium uppercase tracking-wide text-gray-400">Left today</h2>
            <ul className="space-y-1">
              {left.map((row) => {
                const tabs = rowTabs(row);
                const label = todayRowLabel(row);
                return (
                  <li key={row.kind === "book" ? `${row.bookId}:${row.role}` : (row.item.jamTrackId ?? row.item.videoId)!}>
                    <div
                      data-row
                      onClick={fromEmptySpace(() => onOpen(row))}
                      className="flex items-start gap-3 px-3 py-1.5 rounded-md cursor-pointer hover:bg-gray-800 transition-colors"
                    >
                      <button onClick={() => onOpen(row)} title={label} className="h-6 flex items-center gap-3 shrink-0 w-72 min-w-0 text-left">
                        {row.kind === "book" ? <RowTag role={row.role} muted={row.played} /> : <span className="w-14 shrink-0" />}
                        <span className={`min-w-0 truncate text-sm ${row.played ? "text-gray-500 line-through" : "text-gray-200"}`}>{label}</span>
                      </button>
                      <div className="flex-1 min-w-0 leading-6">
                        {tabs.length > 0 && (
                          <TabChips
                            tabs={tabs}
                            rowTitle={row.kind === "book" ? row.entry.title : row.item.title}
                            isDoneToday={isDoneToday}
                            onOpen={(tab) => onOpenTab(row, tab)}
                          />
                        )}
                      </div>
                      {row.kind === "book" && (
                        <span className="block shrink-0 w-52 truncate text-right text-xs leading-6 text-gray-500">{row.bookName}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
