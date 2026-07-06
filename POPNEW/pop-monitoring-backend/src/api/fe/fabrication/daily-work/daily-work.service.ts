import { Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { FabricationDailyWorkRepository } from './daily-work.repository';
import { FeFabricationDailyWorkQueryDto } from './dto/request';
import { FeFabricationDailyWorkRowDbDto } from './dto/internal/daily-work-row.db.dto';
import {
  FeFabricationCardDto,
  FeFabricationDailyWorkResponseDto,
} from './dto/response';
import { resolveDan, resolveZone, STATUS_LABELS } from './daily-work.mapping';

@Injectable()
export class FabricationDailyWorkService {
  constructor(
    private readonly repository: FabricationDailyWorkRepository,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(FabricationDailyWorkService.name);
  }

  /**
   * FE 제관 일일 실적 조회.
   * date 미지정 = 금일. 금일 0건이면 최근 실적일 자동 폴백
   * (FE 조립 daily SP의 '월요일 → 지난 금요일' 규칙과 같은 취지).
   */
  async findDailyWork(
    query: FeFabricationDailyWorkQueryDto,
  ): Promise<FeFabricationDailyWorkResponseDto> {
    const explicit = query.date ? query.date.replace(/-/g, '') : null;
    const requestedDate = explicit ?? this.today();

    let date = requestedDate;
    let rows = await this.repository.findDailyRows(date);
    let autoFallback = false;

    if (rows.length === 0 && !explicit) {
      const latest = await this.repository.findLatestWorkingDate(date);
      if (latest && latest !== date) {
        date = latest;
        rows = await this.repository.findDailyRows(date);
        autoFallback = rows.length > 0;
      }
    }

    const cards = this.buildCards(rows);
    const empSet = new Set<number>();
    const unitSet = new Set<string>();
    const zoneSet = new Set<string>();
    let totalHours = 0;
    for (const c of cards) {
      zoneSet.add(c.zone);
      unitSet.add(`${c.modelName}/${c.serialNo}`);
      totalHours += c.totalHours;
      for (const w of c.workers) empSet.add(w.empSeq);
    }

    this.logger.debug(
      {
        event: 'svc.fabrication_daily.result',
        operation: 'fe_fabrication_daily',
        date,
        requestedDate,
        autoFallback,
        cardCount: cards.length,
      },
      'daily work cards',
    );

    return {
      date,
      requestedDate,
      autoFallback,
      cards,
      summary: {
        activeZones: zoneSet.size,
        units: unitSet.size,
        workers: empSet.size,
        totalHours: Math.round(totalHours * 10) / 10,
      },
    };
  }

  private today(): string {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  /** 작업자 행 → 작업(WorkSeq) 단위 카드 집계 */
  private buildCards(
    rows: FeFabricationDailyWorkRowDbDto[],
  ): FeFabricationCardDto[] {
    const byWork = new Map<number, FeFabricationCardDto>();
    for (const row of rows) {
      const workSeq = Number(row.WorkSeq);
      let card = byWork.get(workSeq);
      if (!card) {
        const procName = String(row.ProcName ?? '');
        const workStatus = Number(row.WorkStatus ?? 0);
        card = {
          workSeq,
          zone: resolveZone(procName),
          dan: resolveDan(procName),
          procName,
          modelName: String(row.ModelName ?? ''),
          serialNo: String(row.SerialNo ?? ''),
          workStatus,
          statusLabel: STATUS_LABELS[workStatus] ?? '-',
          workerCount: 0,
          totalHours: 0,
          workers: [],
        };
        byWork.set(workSeq, card);
      }
      const hours = Number(row.TotalMinutes ?? 0) / 60;
      const worker = {
        empSeq: Number(row.EmpSeq ?? 0),
        name: String(row.EmpName ?? '').trim(),
        hours: Math.round(hours * 10) / 10,
      };
      byWork.set(workSeq, {
        ...card,
        workerCount: card.workerCount + 1,
        totalHours: card.totalHours + hours,
        workers: [...card.workers, worker],
      });
    }
    return Array.from(byWork.values()).map((c) => ({
      ...c,
      totalHours: Math.round(c.totalHours * 10) / 10,
    }));
  }
}
