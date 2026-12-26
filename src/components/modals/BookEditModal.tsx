"use client";

import { useState, useRef } from "react";
import { Book } from "@/types";
import { getBookCoverUrl } from "@/lib/covers";

export interface BookEditModalProps {
  book: Book;
  authorName: string;
  onClose: () => void;
  onSave: (bookId: string, bookName: string, authorName: string) => Promise<void>;
  onCoverUpload?: (bookId: string, file: File) => Promise<void>;
  onCoverUploadFromUrl?: (bookId: string, url: string) => Promise<void>;
  onCoverDelete?: (bookId: string) => Promise<void>;
  onDelete?: (bookId: string) => Promise<void>;
  onResetProgress?: (bookId: string) => Promise<void>;
  /** "Practise from tabs": saved as soon as it is ticked, not with Save. */
  onPractiseFromTabsChange?: (value: boolean) => Promise<void>;
}

export default function BookEditModal({ book, authorName, onClose, onSave, onCoverUpload, onCoverUploadFromUrl, onCoverDelete, onDelete, onResetProgress, onPractiseFromTabsChange }: BookEditModalProps) {
  const [editBookName, setEditBookName] = useState(book.name);
  const [editAuthorName, setEditAuthorName] = useState(authorName);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [coverUrl, setCoverUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [practiseFromTabs, setPractiseFromTabs] = useState(book.practiseFromTabs ?? false);
  const [isSwitching, setIsSwitching] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentCoverUrl = coverPreview || getBookCoverUrl(book);

  const videoCount = book.videos?.length ?? 0;
  const trackLabel = `${book.trackCount} track${book.trackCount !== 1 ? "s" : ""}`;
  const videoLabel = `${videoCount} video${videoCount !== 1 ? "s" : ""}`;
  // A tab book's exercises are its tabs, and a reset clears their ticks too.
  const tabCount = [...(book.tracks ?? []), ...(book.chapters ?? []).flatMap((ch) => ch.tracks)]
    .reduce((n, t) => n + (t.tabs?.length ?? 0), 0);
  const resetLabel = practiseFromTabs
    ? `${tabCount} exercise${tabCount !== 1 ? "s" : ""} (tabs), ${trackLabel} and ${videoLabel}`
    : `${trackLabel} and ${videoLabel}`;

  const handleSave = async () => {
    if (!editBookName.trim() || !editAuthorName.trim()) return;
    setIsSaving(true);
    try {
      await onSave(book.id, editBookName.trim(), editAuthorName.trim());
      onClose();
    } catch (error) {
      console.error("Failed to save book metadata:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePractiseFromTabsChange = async (value: boolean) => {
    if (!onPractiseFromTabsChange) return;
    setPractiseFromTabs(value);
    setIsSwitching(true);
    try {
      await onPractiseFromTabsChange(value);
    } catch (error) {
      console.error("Failed to switch Practise from tabs:", error);
      setPractiseFromTabs(!value);
    } finally {
      setIsSwitching(false);
    }
  };

  const handleCoverSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onCoverUpload) return;

    // Show preview immediately
    const previewUrl = URL.createObjectURL(file);
    setCoverPreview(previewUrl);

    setIsUploadingCover(true);
    try {
      await onCoverUpload(book.id, file);
    } catch (error) {
      console.error("Failed to upload cover:", error);
      setCoverPreview(null);
    } finally {
      setIsUploadingCover(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteConfirm = async () => {
    if (!onDelete) return;
    setIsDeleting(true);
    try {
      await onDelete(book.id);
      onClose();
    } catch (error) {
      console.error("Failed to delete book:", error);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleResetConfirm = async () => {
    if (!onResetProgress) return;
    setIsResetting(true);
    try {
      await onResetProgress(book.id);
      setShowResetConfirm(false);
    } catch (error) {
      console.error("Failed to reset book progress:", error);
    } finally {
      setIsResetting(false);
    }
  };

  const handleCoverUrlSubmit = async () => {
    if (!onCoverUploadFromUrl || !coverUrl.trim()) return;
    setUrlError(null);
    setIsUploadingCover(true);
    setCoverPreview(coverUrl.trim());
    try {
      await onCoverUploadFromUrl(book.id, coverUrl.trim());
      setShowUrlInput(false);
      setCoverUrl("");
    } catch (error) {
      console.error("Failed to upload cover from URL:", error);
      setCoverPreview(null);
      setUrlError(error instanceof Error ? error.message : "Failed to upload");
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleCoverDelete = async () => {
    if (!onCoverDelete) return;
    setIsUploadingCover(true);
    try {
      await onCoverDelete(book.id);
      setCoverPreview(null);
    } catch (error) {
      console.error("Failed to delete cover:", error);
    } finally {
      setIsUploadingCover(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-lg p-4 sm:p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl">
        <h3 className="text-lg font-semibold mb-4 text-white">Edit Book Info</h3>

        {/* Cover Upload Section */}
        <div className="flex items-center gap-4 mb-4">
          <div className="relative w-24 h-24 shrink-0">
            {currentCoverUrl ? (
              <img
                src={currentCoverUrl}
                alt="Book cover"
                className="w-24 h-24 rounded-lg object-cover bg-gray-700"
              />
            ) : (
              <div className="w-24 h-24 bg-gray-700 rounded-lg flex items-center justify-center">
                <svg className="w-10 h-10 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                </svg>
              </div>
            )}
            {isUploadingCover && (
              <div className="absolute inset-0 bg-black/50 rounded-lg flex items-center justify-center">
                <div className="w-6 h-6 border-2 border-gray-400 border-t-white rounded-full animate-spin" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploadingCover || !onCoverUpload}
              className="px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-gray-300 hover:text-white transition-colors"
            >
              Upload Cover
            </button>
            {onCoverUploadFromUrl && (
              <button
                type="button"
                onClick={() => { setShowUrlInput((v) => !v); setUrlError(null); }}
                disabled={isUploadingCover}
                className="px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-gray-300 hover:text-white transition-colors"
              >
                {showUrlInput ? "Cancel URL" : "From URL"}
              </button>
            )}
            {book.customCoverPath && onCoverDelete && (
              <button
                type="button"
                onClick={handleCoverDelete}
                disabled={isUploadingCover}
                className="px-3 py-1.5 text-sm text-red-400 hover:text-red-300 disabled:opacity-50 transition-colors"
              >
                Remove Cover
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleCoverSelect}
          />
        </div>

        {showUrlInput && onCoverUploadFromUrl && (
          <div className="mb-4">
            <label className="block text-sm text-gray-400 mb-1">Image URL</label>
            <div className="flex gap-2">
              <input
                type="url"
                value={coverUrl}
                onChange={(e) => setCoverUrl(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleCoverUrlSubmit(); }}
                placeholder="https://example.com/cover.jpg"
                className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500 text-sm"
                disabled={isUploadingCover}
                autoFocus
              />
              <button
                type="button"
                onClick={handleCoverUrlSubmit}
                disabled={isUploadingCover || !coverUrl.trim()}
                className="px-3 py-2 text-sm bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-medium text-white transition-colors"
              >
                {isUploadingCover ? "Fetching..." : "Fetch"}
              </button>
            </div>
            {urlError && <p className="text-xs text-red-400 mt-1">{urlError}</p>}
          </div>
        )}

        <p className="text-sm text-gray-400 mb-4">
          This will update all {book.trackCount} track{book.trackCount !== 1 ? "s" : ""} in this book.
        </p>
        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">Book Name</label>
            <input
              type="text"
              value={editBookName}
              onChange={(e) => setEditBookName(e.target.value)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500"
            />
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">Author Name</label>
            <input
              type="text"
              value={editAuthorName}
              onChange={(e) => setEditAuthorName(e.target.value)}
              className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white focus:outline-none focus:border-green-500"
            />
          </div>
        </div>
        {onPractiseFromTabsChange && (
          <div className="mt-4">
            <label className="flex items-center gap-2 text-sm text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={practiseFromTabs}
                onChange={(e) => handlePractiseFromTabsChange(e.target.checked)}
                disabled={isSwitching}
                className="w-4 h-4 accent-green-500"
              />
              Practise from tabs
            </label>
            <p className="text-xs text-gray-500 mt-1 ml-6">
              List this book&apos;s tabs as its exercises; the recordings stay under Recordings for reference.
            </p>
          </div>
        )}
        {/* Reset Progress */}
        {onResetProgress && (
          <div className="mt-6 pt-4 border-t border-gray-700">
            <h4 className="text-sm font-medium text-gray-300 mb-1">Reset Progress</h4>
            <p className="text-xs text-gray-500 mb-3">
              Clears complete / in-progress on all {resetLabel} in this book.
              Last-played dates and favourites are kept.
            </p>
            {showResetConfirm ? (
              <div className="p-3 bg-yellow-900/20 border border-yellow-700/50 rounded-lg">
                <p className="text-sm text-yellow-200 mb-3">
                  Reset progress for <span className="font-semibold">{book.name}</span>?
                  All {resetLabel} go back to the default state.
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => setShowResetConfirm(false)}
                    disabled={isResetting}
                    className="px-3 py-1.5 text-sm text-gray-300 hover:text-white transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleResetConfirm}
                    disabled={isResetting}
                    className="px-3 py-1.5 text-sm bg-yellow-600 hover:bg-yellow-700 disabled:bg-yellow-800 disabled:cursor-not-allowed rounded font-medium text-white transition-colors"
                  >
                    {isResetting ? "Resetting..." : "Yes, Reset"}
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowResetConfirm(true)}
                disabled={isSaving || isDeleting || isResetting}
                className="px-3 py-1.5 text-sm bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed rounded text-gray-300 hover:text-white transition-colors"
              >
                Reset Progress
              </button>
            )}
          </div>
        )}

        {/* Delete Confirmation */}
        {showDeleteConfirm && onDelete && (
          <div className="mt-6 p-3 bg-red-900/30 border border-red-700/50 rounded-lg">
            <p className="text-sm text-red-300 mb-3">
              Delete <span className="font-semibold text-red-200">{book.name}</span> and all its {book.trackCount} track{book.trackCount !== 1 ? "s" : ""}, videos, and files? This cannot be undone.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeleting}
                className="px-3 py-1.5 text-sm text-gray-300 hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="px-3 py-1.5 text-sm bg-red-600 hover:bg-red-700 disabled:bg-red-800 disabled:cursor-not-allowed rounded font-medium text-white transition-colors"
              >
                {isDeleting ? "Deleting..." : "Yes, Delete"}
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-between items-center mt-6">
          {onDelete && !showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              disabled={isSaving || isDeleting}
              className="px-4 py-2 text-red-400 hover:text-red-300 disabled:opacity-50 transition-colors text-sm"
            >
              Delete Book
            </button>
          ) : (
            <div />
          )}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              disabled={isSaving || isDeleting}
              className="px-4 py-2 text-gray-400 hover:text-white transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={isSaving || isDeleting || !editBookName.trim() || !editAuthorName.trim()}
              className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded font-medium transition-colors text-white"
            >
              {isSaving ? "Saving..." : "Save All"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
