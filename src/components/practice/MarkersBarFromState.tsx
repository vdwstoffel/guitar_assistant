import MarkersBar from "@/components/MarkersBar";
import type { MarkerBarState } from "@/components/BottomPlayer";
import type { JamTrackMarker, Marker } from "@/types";

interface MarkersBarFromStateProps {
  /** What the player reports about its markers (BottomPlayer's onMarkerBarStateChange). */
  state: MarkerBarState;
  markers: (Marker | JamTrackMarker)[];
  layout?: "vertical";
  visible: boolean;
  onRename: (markerId: string, name: string) => void;
  onDelete: (markerId: string) => void;
  onClearAll: () => void;
  onTempoChange: (tempo: number | null, timeSignature: string) => void;
  pageFlipAnticipation: boolean;
  onPageFlipAnticipationChange: (value: boolean) => void;
}

/**
 * The markers bar for the player above it, wired from the state the player
 * reports. Drawn full width under the practice frame, or as a column beside
 * the book's page in fit-to-page mode.
 */
export default function MarkersBarFromState({
  state,
  markers,
  layout,
  visible,
  onRename,
  onDelete,
  onClearAll,
  onTempoChange,
  pageFlipAnticipation,
  onPageFlipAnticipationChange,
}: MarkersBarFromStateProps) {
  return (
    <MarkersBar
      markers={markers}
      visible={visible}
      layout={layout}
      leadIn={state.leadIn}
      editingMarkerId={state.editingMarkerId}
      editingMarkerName={state.editingMarkerName}
      currentTime={state.currentTime}
      onLeadInChange={state.setLeadIn}
      onAddMarker={state.addMarker}
      onJumpToMarker={state.jumpToMarker}
      onStartEdit={(id, name) => {
        state.setEditingMarkerId(id);
        state.setEditingMarkerName(name);
      }}
      onEditNameChange={state.setEditingMarkerName}
      onSaveEdit={(markerId, name) => {
        onRename(markerId, name);
        state.setEditingMarkerId(null);
      }}
      onCancelEdit={() => state.setEditingMarkerId(null)}
      onDelete={onDelete}
      onClearAll={onClearAll}
      formatTime={state.formatTime}
      isCountingIn={state.isCountingIn}
      currentCountInBeat={state.currentCountInBeat}
      totalCountInBeats={state.totalCountInBeats}
      trackTempo={state.trackTempo}
      trackTimeSignature={state.trackTimeSignature}
      onTempoChange={onTempoChange}
      pageFlipAnticipation={pageFlipAnticipation}
      onPageFlipAnticipationChange={onPageFlipAnticipationChange}
    />
  );
}
