// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { MarkerBarState } from "@/components/BottomPlayer";

// Capture what MarkersBar is given, so the wiring can be checked directly.
const seen: { props: Record<string, unknown> | null } = { props: null };
vi.mock("@/components/MarkersBar", () => ({
  default: (props: Record<string, unknown>) => {
    seen.props = props;
    return null;
  },
}));

import MarkersBarFromState from "./MarkersBarFromState";

afterEach(cleanup);

const state = (): MarkerBarState => ({
  showMarkers: true, setShowMarkers: vi.fn(), leadIn: 2, setLeadIn: vi.fn(),
  editingMarkerId: "m1", setEditingMarkerId: vi.fn(), editingMarkerName: "Old", setEditingMarkerName: vi.fn(),
  currentTime: 12, jumpToMarker: vi.fn(), addMarker: vi.fn(), formatTime: (s) => `${s}s`,
  isCountingIn: false, currentCountInBeat: 0, totalCountInBeats: 4, trackTempo: 120, trackTimeSignature: "4/4", volume: 80,
});

const renderBar = (over: Partial<Parameters<typeof MarkersBarFromState>[0]> = {}) => {
  const props = {
    state: state(), markers: [], visible: true,
    onRename: vi.fn(), onDelete: vi.fn(), onClearAll: vi.fn(), onTempoChange: vi.fn(),
    pageFlipAnticipation: true, onPageFlipAnticipationChange: vi.fn(), ...over,
  };
  render(<MarkersBarFromState {...props} />);
  return props;
};

describe("MarkersBarFromState", () => {
  it("saves a rename and leaves edit mode", () => {
    const props = renderBar();
    (seen.props!.onSaveEdit as (id: string, name: string) => void)("m1", "New");
    expect(props.onRename).toHaveBeenCalledWith("m1", "New");
    expect(props.state.setEditingMarkerId).toHaveBeenCalledWith(null);
  });

  it("starts an edit with the marker's id and name", () => {
    const props = renderBar();
    (seen.props!.onStartEdit as (id: string, name: string) => void)("m2", "Verse");
    expect(props.state.setEditingMarkerId).toHaveBeenCalledWith("m2");
    expect(props.state.setEditingMarkerName).toHaveBeenCalledWith("Verse");
  });

  it("passes layout, visibility and the player's state through", () => {
    renderBar({ layout: "vertical", visible: false });
    expect(seen.props).toMatchObject({ layout: "vertical", visible: false, leadIn: 2, currentTime: 12, trackTempo: 120, pageFlipAnticipation: true });
  });
});
