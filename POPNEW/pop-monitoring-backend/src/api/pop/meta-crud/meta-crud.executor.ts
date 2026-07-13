import { Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { MssqlService } from '../../../infra/mssql/mssql.service';
import {
  buildQueryEnvelope, buildWriteEnvelope, hasErrorRows, recordsToRows,
} from './envelope.util';
import { MetaCrudRegistry, spWhitelist } from './meta-crud.types';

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
      workingTag: 'Q',
      userSeq,
      pgmSeq: reg.pgmSeq,
    });
    const result = await request.execute(def.sp);
    return (result.recordset ?? []) as Record<string, unknown>[];
  }

  /** K-WF Tx=143001 재현: 전 단계 단일 트랜잭션, Status!=0 시 롤백. 직전출력 0행이면 후속 생략. */
  async execWriteChain(
    reg: MetaCrudRegistry,
    chainKey: string,
    rows: readonly Record<string, unknown>[],
    userSeq: number,
  ): Promise<WriteChainResult> {
    const chain = reg.chains[chainKey];
    if (!chain) throw new Error(`미등록 체인: ${reg.screenKey}.${chainKey}`);
    const whitelist = spWhitelist(reg);
    const chainBlock = reg.chainDataBlocks?.[chainKey] ?? reg.dataBlock;
    const tx = new sql.Transaction(this.mssql.getPool());
    await tx.begin();
    try {
      const originalXml = buildWriteEnvelope(rows, chainBlock);
      let previousRows: Record<string, unknown>[] = recordsToRows(rows);
      let lastRows: Record<string, unknown>[] = [];
      let executed = false;
      for (const step of chain) {
        if (!whitelist.has(step.sp)) {
          throw new Error(`화이트리스트 밖 SP: ${step.sp}`);
        }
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
