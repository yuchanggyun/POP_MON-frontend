import { Injectable } from '@nestjs/common';
import { SvcMenuRepository } from './svc-menu.repository';
import { SvcScreen } from './svc-menu.registry';

export interface SvcMenuItem { route: string; pgmSeq: number; secu: string }

@Injectable()
export class SvcMenuService {
  constructor(private readonly repo: SvcMenuRepository) {}
  async getMenu(userSeq: number, companySeq: number, screens: SvcScreen[]): Promise<SvcMenuItem[]> {
    const granted = await this.repo.findGrantedPgmSeqs(userSeq, companySeq, screens.map((s) => s.pgmSeq));
    const map = new Map(granted.map((g) => [g.pgmSeq, g.secu]));
    return screens.filter((s) => map.has(s.pgmSeq)).map((s) => ({ route: s.route, pgmSeq: s.pgmSeq, secu: map.get(s.pgmSeq)! }));
  }
}
