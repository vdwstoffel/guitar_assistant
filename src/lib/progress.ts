// Progress state shared by Track and BookVideo.
//
// "Resetting progress" means returning an item to its default state: neither
// completed nor in-progress. It deliberately does NOT clear play history —
// lastPlayedAt and favorite survive a reset.

export interface ResetProgressData {
  completed: false;
  completedAt: null;
  inProgress: false;
}

// Fields a progress reset must never write. Asserted in progress.test.ts so a
// future edit cannot silently widen the reset into the user's play history.
export const PRESERVED_PROGRESS_FIELDS = [
  "lastPlayedAt",
  "favorite",
] as const;

// The field-set that clears completed / in-progress state.
export function resetProgressData(): ResetProgressData {
  return {
    completed: false,
    completedAt: null,
    inProgress: false,
  };
}

export interface ProgressPatchData {
  completed?: boolean;
  completedAt?: Date | null;
  inProgress?: boolean;
}

// The rules a PATCH applies to completed / inProgress: completing stamps
// completedAt and clears inProgress; un-completing clears completedAt;
// marking in progress clears completed. Shared by Track and TrackTab routes.
export function progressPatchData(
  body: { completed?: boolean; inProgress?: boolean },
  now: Date,
): ProgressPatchData {
  const data: ProgressPatchData = {};
  if (body.completed !== undefined) {
    data.completed = body.completed;
    data.completedAt = body.completed ? now : null;
    if (body.completed) data.inProgress = false;
  }
  if (body.inProgress !== undefined) {
    data.inProgress = body.inProgress;
    if (body.inProgress) data.completed = false;
  }
  return data;
}
