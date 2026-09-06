import { ForbiddenException, Injectable } from '@nestjs/common';
import { PopVirtWorkEntryProcRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { Row } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.repository';
import { OutsrcContext } from 'src/common/auth/outsrc-session.decorator';
import { OutsrcRepository } from './outsrc.repository';
import {
  OutsrcVirtOrdersQueryDto,
  OutsrcVirtProcsQueryDto,
  OutsrcVirtWorkersQueryDto,
} from './dto/outsrc-query.dto';

/** CP 사업부. 외주 페이지는 CP 붐제관 전용이므로 서버가 고정한다 — 요청에서 받지 않는다. */
const CP_FACT_UNIT = 2;

/**
 * 외주 전용 조회 서비스.
 *
 * 기존 `pop-virt-work-entry` 의 repository 함수를 **재사용**하고, 그 위에
 * 세션 구역(`outsrc.procLocSeq`) 필터를 서버에서 덧씌운다. 기존 파일은 수정하지 않는다.
 */
@Injectable()
export class OutsrcService {
  constructor(
    private readonly virtRepo: PopVirtWorkEntryProcRepository,
    private readonly outsrcRepo: OutsrcRepository,
  ) {}

  /**
   * 가상 작업지시 목록.
   * ⚠ 지시는 **호기 단위**라 업체로 좁혀지지 않는다 — 사업부만 서버가 고정한다.
   */
  async fetchVirtOrders(q: OutsrcVirtOrdersQueryDto): Promise<Row[]> {
    return this.virtRepo.fetchVirtOrders({
      factUnit: CP_FACT_UNIT,
      status: q.status,
      fromDate: q.fromDate,
      toDate: q.toDate,
    });
  }

  /**
   * 지시의 공정 전개행 — **세션 구역만** 돌려준다.
   *
   * 필터 없이 그대로 돌려주면 템플릿 전개 46행 전부(사내 조립 구역 2행 포함)가
   * 외주 화면에 뜬다. 구역은 행마다 있으므로(`VirtPlanProc.ProcLocSeq`) 필터가 한 줄이다.
   */
  async fetchVirtProcs(
    ctx: OutsrcContext,
    q: OutsrcVirtProcsQueryDto,
  ): Promise<Row[]> {
    const rows = await this.virtRepo.fetchVirtProcs(q);
    return rows.filter((r) => Number(r.ProcLocSeq) === ctx.procLocSeq);
  }

  /**
   * 실적행의 투입 작업자.
   * 그 실적행이 세션 구역 소속이 아니면 거부한다 — 타 구역 실적을 열어 보지 못하게.
   */
  async fetchVirtWorkers(
    ctx: OutsrcContext,
    q: OutsrcVirtWorkersQueryDto,
  ): Promise<Row[]> {
    await this.assertWorkInZone(ctx, q.virtWorkSeq);
    return this.virtRepo.fetchVirtWorkers(q);
  }

  /** 실적행이 세션 구역에 속하는지 확인한다. 아니면 403. */
  async assertWorkInZone(ctx: OutsrcContext, virtWorkSeq: number): Promise<void> {
    const loc = await this.outsrcRepo.findWorkProcLocSeq(virtWorkSeq);
    if (loc === null || loc !== ctx.procLocSeq) {
      throw new ForbiddenException('이 작업구역의 실적이 아닙니다.');
    }
  }
}
