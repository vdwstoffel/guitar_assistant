"use client";

import { useState } from "react";
import type { Chapter } from "@/types";
import type { TabBookRow } from "@/lib/tabBook";

export interface TabItemEditModalProps {
  row: TabBookRow;
  /** The book's chapters, to list the exercise under. */
  chapters: Chapter[];
  onClose: () => void;
  /** pdfPage null: the tab has no page of its own and opens at its recording's. chapterId null: uncategorized. */
  onSave: (name: string, pdfPage: number | null, chapterId: string | null) => Promise<void>;
}

/** A tab book's exercise: its name, its own page and its chapter. */
export default function TabItemEditModal({ row, chapters, onClose, onSave }: TabItemEditModalProps) {
  const [editName, setEditName] = useState(row.tab.name);
  // The tab's own page, not the recording's it falls back to: saving
  // unchanged must not pin the fallback onto the tab.
  const [editPdfPage, setEditPdfPage] = useState<number | null>(row.tab.pdfPage ?? null);
  // A chapter that is not this book's lists it as uncategorized (lib/tabBook): save it so.
  const [editChapterId, setEditChapterId] = useState<string | null>(
    chapters.some((ch) => ch.id === row.tab.chapterId) ? row.tab.chapterId ?? null : null
  );
  const [isSaving, setIsSaving] = useState(false);
  const fallbackPage = row.track.pdfPage;

  const handleSave = async () => {
    if (!editName.trim()) return;
    setIsSaving(true);
    try {
      await onSave(editName.trim(), editPdfPage, editChapterId);
      onClose();
    } catch (error) {
      console.error("Failed to save exercise:", error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg p-4 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
        <h3 className="text-lg font-semibold mb-1 text-white">Edit Exercise</h3>
        <p className="text-sm text-gray-400 mb-4">A tab on {row.track.title}</p>
        <div className="space-y-4">
          <div>
            <label htmlFor="tab-item-name" className="block text-sm text-gray-400 mb-1">Name</label>
            <input
              id="tab-item-name"
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && handleSave()}
            />
          </div>
          <div>
            <label htmlFor="tab-item-page" className="block text-sm text-gray-400 mb-1">PDF Page</label>
            <input
              id="tab-item-page"
              type="number"
              min={1}
              value={editPdfPage ?? ""}
              onChange={(e) => setEditPdfPage(e.target.value ? Math.max(1, parseInt(e.target.value) || 1) : null)}
              placeholder={fallbackPage ? String(fallbackPage) : "Auto"}
              className="w-24 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              {fallbackPage ? `Empty: the recording's page (p.${fallbackPage})` : "Opens this page with the tab"}
            </p>
          </div>
          <div>
            <label htmlFor="tab-item-chapter" className="block text-sm text-gray-400 mb-1">Chapter</label>
            <select
              id="tab-item-chapter"
              value={editChapterId ?? ""}
              onChange={(e) => setEditChapterId(e.target.value || null)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500"
            >
              <option value="">No chapter</option>
              {[...chapters].sort((a, b) => a.sortOrder - b.sortOrder).map((chapter) => (
                <option key={chapter.id} value={chapter.id}>
                  {chapter.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-gray-500 mt-1">List this exercise under a chapter</p>
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-6">
          <button
            onClick={onClose}
            disabled={isSaving}
            className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !editName.trim()}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-medium transition-colors text-white"
          >
            {isSaving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
