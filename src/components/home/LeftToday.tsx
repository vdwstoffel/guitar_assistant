import { todayRowLabel, type TodayRow } from "@/lib/homeSections";
import RowTag from "./RowTag";

/**
 * Home's right side while nothing is loaded: the rows not played yet today,
 * in the list's order (lib/homeSections todayRows). A click opens a row as
 * its row in the list does. Once everything is played it says so.
 */
export default function LeftToday({ rows, onOpen }: { rows: TodayRow[]; onOpen: (row: TodayRow) => void }) {
  const left = rows.filter((r) => !r.played);
  return (
    <div className="h-full overflow-y-auto bg-gray-900 flex">
      <div className="m-auto w-full max-w-xl p-6">
        {left.length === 0 ? (
          <p className="text-center text-lg text-green-400">All played today</p>
        ) : (
          <>
            <h2 className="mb-3 text-center text-sm font-medium uppercase tracking-wide text-gray-400">Left today</h2>
            <ul className="space-y-1">
              {left.map((row) => (
                <li key={row.kind === "book" ? `${row.bookId}:${row.role}` : (row.item.jamTrackId ?? row.item.videoId)!}>
                  <button
                    onClick={() => onOpen(row)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-left hover:bg-gray-800 transition-colors"
                  >
                    {row.kind === "book" ? <RowTag role={row.role} /> : <span className="w-14 shrink-0" />}
                    <span className="flex-1 min-w-0 truncate text-sm text-gray-200">{todayRowLabel(row)}</span>
                    {row.kind === "book" && <span className="shrink-0 text-xs text-gray-500 truncate max-w-[45%]">{row.bookName}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
