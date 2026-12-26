-- Undo the tab-books schema change (feature/tab-books), so a commit from
-- before it can start against this database again: its `prisma db push`
-- refuses columns it does not know.
--
-- Back up first:  cp prisma/guitar_assistant.db prisma/guitar_assistant.db.backup
-- Run with:       sqlite3 prisma/guitar_assistant.db < prisma/migrations/20261226000000_tab_books/down.sql
--
-- Tab progress (completed, in progress, dates), the page each tab was
-- assigned to and the chapter each tab was filed under are LOST, as is each
-- book's "Practise from tabs" switch. The tabs themselves are kept.
-- Book's column is plain and is simply dropped (needs SQLite >= 3.35).
-- TrackTab.chapterId has a foreign key and an index, which DROP COLUMN
-- refuses, so TrackTab is rebuilt without the new columns.

PRAGMA foreign_keys=OFF;
BEGIN;
ALTER TABLE "Book" DROP COLUMN "practiseFromTabs";

CREATE TABLE "new_TrackTab" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "alphatex" TEXT,
    "tempo" INTEGER NOT NULL DEFAULT 120,
    "playbackSpeed" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "trackId" TEXT,
    "bookVideoId" TEXT,
    CONSTRAINT "TrackTab_trackId_fkey" FOREIGN KEY ("trackId") REFERENCES "Track" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TrackTab_bookVideoId_fkey" FOREIGN KEY ("bookVideoId") REFERENCES "BookVideo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_TrackTab" ("id", "name", "alphatex", "tempo", "playbackSpeed", "sortOrder", "trackId", "bookVideoId")
    SELECT "id", "name", "alphatex", "tempo", "playbackSpeed", "sortOrder", "trackId", "bookVideoId" FROM "TrackTab";
DROP TABLE "TrackTab";
ALTER TABLE "new_TrackTab" RENAME TO "TrackTab";
CREATE INDEX "TrackTab_trackId_idx" ON "TrackTab"("trackId");
CREATE INDEX "TrackTab_bookVideoId_idx" ON "TrackTab"("bookVideoId");
COMMIT;
PRAGMA foreign_keys=ON;
