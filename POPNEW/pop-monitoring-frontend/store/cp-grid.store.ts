// store/cp-grid.store.ts
"use client";

import { create } from "zustand";

type CpGridState = {
  isPaused: boolean;
  refreshInterval: number;

  setIsPaused: (paused: boolean) => void;
  setRefreshInterval: (interval: number) => void;
};

export const useCpGridStore = create<CpGridState>((set) => ({
  isPaused: false,
  refreshInterval: 10000,

  setIsPaused: (paused) => set({ isPaused: paused }),
  setRefreshInterval: (interval) => set({ refreshInterval: interval }),
}));
