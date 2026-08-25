import { Injectable } from '@nestjs/common';
import { SvcProcessQueryRepository } from './process.query.repository';
import { ProcessWriteRepository, ProcessWriteInput } from './process.write.repository';

const toProcSeq = (v: string | undefined): number => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isInteger(n) && n > 0 ? n : 0;
};

export interface ProcessDetail {
  master: Record<string, unknown> | null;
  materials: Record<string, unknown>[]; // 투입자재(Q1 — CostType=8907001 부품비)
  expenses: Record<string, unknown>[]; // 부대비매출(Q2 — 그 외)
  works: Record<string, unknown>[];
  buys: Record<string, unknown>[];
  qcs: Record<string, unknown>[]; // QC 미등록 품목행 포함(ProcQcSeq NULL) — 클라가 필터
}

@Injectable()
export class SvcProcessService {
  constructor(
    private readonly queryRepo: SvcProcessQueryRepository,
    private readonly writeRepo: ProcessWriteRepository,
  ) {}

  /**
   * 서비스처리 단건 상세(수정 로드) — 마스터(포트-SELECT) + 그리드 5종(EXEC, DML-0 실측).
   * procSeq 미지정/0이면 조회하지 않고 빈 결과(reception detail 과 동일 관례).
   */
  async detail(query: Record<string, string>): Promise<ProcessDetail> {
    const procSeq = toProcSeq(query.procSeq);
    if (procSeq === 0) {
      return { master: null, materials: [], expenses: [], works: [], buys: [], qcs: [] };
    }
    const [masterRows, materials, expenses, works, buys, qcs] = await Promise.all([
      this.queryRepo.queryMaster(procSeq),
      this.queryRepo.queryItems(procSeq, 'Q1'),
      this.queryRepo.queryItems(procSeq, 'Q2'),
      this.queryRepo.queryWorks(procSeq),
      this.queryRepo.queryBuys(procSeq),
      this.queryRepo.queryQcs(procSeq),
    ]);
    return { master: masterRows[0] ?? null, materials, expenses, works, buys, qcs };
  }

  /**
   * 서비스처리 신규 저장 — P5. 원화면 Save 버튼의 6체인·12SP를 단일 트랜잭션으로 EXEC 위임
   * (헤더 Check→ConfirmDelete→Save→ConfirmCreate → 그리드별 Check→Save, 상세는 write repo).
   * 게이트(SVC_WRITE_ENABLED_PROCESS)는 컨트롤러 소관. 범위=신규(WorkingTag='A')만.
   */
  async save(dto: ProcessWriteInput): Promise<{ procSeq: number; procNo: string }> {
    return this.writeRepo.write(dto);
  }
}
