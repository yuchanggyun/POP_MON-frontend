// store/track.store.ts
"use client";

import { create } from "zustand";

type TrackState = {
  selectedLotId: string | null;
  autoCycleEnabled: boolean;
  cycleOrder: string[];
  cycleIndex: number;

  setSelectedLotId: (id: string) => void;
  setAutoCycleEnabled: (v: boolean) => void;
  setCycleOrder: (ids: string[]) => void;
  setCycleIndex: (idx: number) => void;
};

export const useTrackStore = create<TrackState>((set) => ({
  selectedLotId: null,
  autoCycleEnabled: true,
  cycleOrder: [],
  cycleIndex: 0,

  setSelectedLotId: (id) => set({ selectedLotId: id }),
  setAutoCycleEnabled: (v) => set({ autoCycleEnabled: v }),
  setCycleOrder: (ids) => set({ cycleOrder: ids }),
  setCycleIndex: (idx) => set({ cycleIndex: idx }),
}));
