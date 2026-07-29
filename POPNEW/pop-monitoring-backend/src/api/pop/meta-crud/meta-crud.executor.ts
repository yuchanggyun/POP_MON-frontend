import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import {
  buildQueryEnvelope,
  buildWriteEnvelope,
  hasErrorRows,
  recordsToRows,
} from './envelope.util';
import { MetaCrudRegistry } from './meta-crud.types';
import { assertNoMixedNewAndExisting } from './write-tag-guard';

interface StandardParams {
  xml: string;
  serviceSeq: number;
  workingTag: string;
  userSeq: number;
  pgmSeq: number;
}

export interface WriteChainResult {
  ok: boolean;
  rows: Record<string, unknown>[];
}

@Injectable()
export class MetaCrudExecutor {
  constructor(private readonly mssql: MssqlService) {}

  async execQuery(
    reg: MetaCrudRegistry,
    queryKey: string,
    fields: Record<string, unknown>,
    userSeq = 0,
  ): Promise<Record<string, unknown>[]> {
    const def = reg.queries[queryKey];
    if (!def) throw new Error(`미등록 조회: ${reg.screenKey}.${queryKey}`);
    const request = this.mssql.request();
    this.bindStandardParams(request, {
      xml: buildQueryEnvelope(fields, def.dataBlock ?? reg.dataBlock),
      serviceSeq: def.serviceSeq ?? reg.defaultServiceSeq,
      // ★ 'Q'는 **폴백일 뿐 안전한 기본값이 아니다** (QA R04 C-1).
      //   `@WorkingTag`로 GOTO 분기하고 기본 경로가 없는 SP는 'Q'에서 빈 결과를 준다.
      //   그런 SP는 registry에 workingTag를 명시해야 한다 — 상세는 MetaCrudQueryDef 주석.
      workingTag: def.workingTag ?? 'Q',
      userSeq,
      pgmSeq: reg.pgmSeq,
    });
    const result = await request.execute(def.sp);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /**
   * K-WF Tx=143001 재현: 전 단계 단일 트랜잭션, Status!=0 시 롤백. 직전출력 0행이면 후속 생략.
   *
   * ★ 혼합 저장(A + U/D 동시) 차단 — ARCH-01 B안. 이 엔진을 쓰는 **모든 화면**에 적용된다.
   *   트랜잭션 시작·풀 획득보다 **먼저** 던져서 DB를 한 번도 건드리지 않고 400으로 끝낸다.
   */
  async execWriteChain(
    reg: MetaCrudRegistry,
    chainKey: string,
    rows: readonly Record<string, unknown>[],
    userSeq: number,
  ): Promise<WriteChainResult> {
    const chain = reg.chains[chainKey];
    if (!chain) throw new Error(`미등록 체인: ${reg.screenKey}.${chainKey}`);
    assertNoMixedNewAndExisting(rows, {
      screenKey: reg.screenKey,
      chainKey,
    });
    // ※ 과거 여기서 `spWhitelist(reg)`로 step.sp를 검사했으나 **항진명제**라 제거했다
    //   (QA R02-11 / ARCH-02 이슈3). whitelist가 검사 대상과 같은 출처(reg.chains)라
    //   항상 통과하면서 "방어되고 있다"는 착각만 만들었다.
    //   실제 방어는 "registry가 코드 내 리터럴"이라는 불변식 + 빌드타임 드리프트 테스트다.
    //   상세·조건부 트리거는 `meta-crud.types.ts`의 spWhitelist 주석 참조.
    const chainBlock = reg.chainDataBlocks?.[chainKey] ?? reg.dataBlock;
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const originalXml = buildWriteEnvelope(rows, chainBlock);
      let previousRows: Record<string, unknown>[] = recordsToRows(rows);
      let lastRows: Record<string, unknown>[] = [];
      let executed = false;
      for (const step of chain) {
        // K-WF 후속생략(work-entry proc.repository.ts:247-248 선례): 직전 단계가 실행됐고
        // 그 출력이 0행이면, 직전출력을 입력으로 받는(previous) 단계는 건너뛴다.
        // executed 플래그로 '첫 단계가 previous'인 경우의 오발화를 막는다(첫 단계는 초기 rows로 실행).
        if (step.input === 'previous' && executed && lastRows.length === 0) {
          break;
        }
        const xml =
          step.input === 'original'
            ? originalXml
            : buildWriteEnvelope(previousRows, chainBlock);
        const request = new sql.Request(tx);
        this.bindStandardParams(request, {
          xml,
          serviceSeq: step.serviceSeq ?? reg.defaultServiceSeq,
          workingTag: '',
          userSeq,
          pgmSeq: reg.pgmSeq,
        });
        const result = await request.execute(step.sp);
        lastRows = recordsToRows(
          (result.recordset ?? []) as Record<string, unknown>[],
        );
        executed = true;
        if (hasErrorRows(lastRows)) {
          await tx.rollback();
          return { ok: false, rows: lastRows };
        }
        previousRows = lastRows;
      }
      await tx.commit();
      return { ok: true, rows: lastRows };
    } catch (e) {
      try {
        await tx.rollback();
      } catch {
        // begin 실패/이중 롤백은 원 예외를 우선 전파
      }
      throw e;
    }
  }

  private bindStandardParams(request: sql.Request, p: StandardParams): void {
    request.input('xmlDocument', sql.NVarChar(sql.MAX), p.xml);
    request.input('xmlFlags', sql.Int, 2);
    request.input('ServiceSeq', sql.Int, p.serviceSeq);
    request.input('WorkingTag', sql.NVarChar(10), p.workingTag);
    request.input('CompanySeq', sql.Int, 1);
    request.input('LanguageSeq', sql.Int, 1);
    request.input('UserSeq', sql.Int, p.userSeq);
    request.input('PgmSeq', sql.Int, p.pgmSeq);
  }
}
