import { Injectable } from '@nestjs/common';
import { HedWipRepository } from './wip.repository';
import { buildBoard, WipLocation } from './wip.mapper';

export type BuKey = 'fe' | 'cp' | 'at';
const BU_MAP: Record<BuKey, { bizUnit: number; factUnit: number }> = {
  fe: { bizUnit: 2, factUnit: 3 },
  cp: { bizUnit: 1, factUnit: 2 },
  at: { bizUnit: 5, factUnit: 4 },
};

export interface WipData {
  bu: BuKey;
  bizUnit: number;
  factUnit: number;
  generatedAt: string;
  summary: { liveUnits: number; fossilUnits: number; unmappedUnits: number };
  locations: WipLocation[];
}

@Injectable()
export class HedWipService {
  constructor(private readonly repo: HedWipRepository) {}

  async getWip(bu: BuKey): Promise<WipData> {
    const { bizUnit, factUnit } = BU_MAP[bu];
    const raw = await this.repo.fetchWip(bizUnit, factUnit);
    const board = buildBoard(raw.locs, raw.units, bu === 'at');
    return {
      bu,
      bizUnit,
      factUnit,
      generatedAt: new Date().toISOString(),
      summary: {
        liveUnits: board.liveUnits,
        fossilUnits: board.fossilUnits,
        unmappedUnits: board.unmappedUnits,
      },
      locations: board.locations,
    };
  }
}
