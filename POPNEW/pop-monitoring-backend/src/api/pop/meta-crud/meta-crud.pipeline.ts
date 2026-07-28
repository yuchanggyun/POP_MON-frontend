import type { WriteChainResult } from './meta-crud.executor';
import {
  MetaCrudRegistry,
  PipelineChain,
  PipelineSource,
} from './meta-crud.types';
import { assertNoMixedNewAndExisting } from './write-tag-guard';

type Row = Record<string, unknown>;

/** runPipeline이 의존하는 단일-체인 실행 원자 (MetaCrudExecutor.execWriteChain 구조 부분). */
export interface WriteChainRunner {
  execWriteChain(
    reg: MetaCrudRegistry,
    chainKey: string,
    rows: readonly Row[],
    userSeq: number,
  ): Promise<WriteChainResult>;
}

export interface PipelineResult {
  ok: boolean;
  /** 체인키별 실행 결과 (실패 시 실패 체인까지만) */
  results: Record<string, WriteChainResult>;
}

/** keyBag: 체인키별 내보낸 스칼라 키 + (선택) 전체 출력행 */
type KeyBag = Record<string, { scalar?: Row; rows?: Row[] }>;

/** source 해석: 'master'|'detail'=원본 배열, {fromChainOutput,project}=직전 체인 출력행 투영. */
function resolveSource(
  source: PipelineSource,
  payloads: { master?: Row[]; detail?: Row[] },
  keyBag: KeyBag,
): Row[] {
  if (source === 'master') return payloads.master ?? [];
  if (source === 'detail') return payloads.detail ?? [];
  const upstream = keyBag[source.fromChainOutput]?.rows ?? [];
  return upstream.map((row) => projectRow(row, source.project));
}

/** project 컬럼만 뽑아 새 행 생성 (없는 컬럼은 제외). */
function projectRow(row: Row, cols: string[]): Row {
  const out: Row = {};
  for (const col of cols) {
    if (col in row) out[col] = row[col];
  }
  return out;
}

/** injectKeys: keyBag[from].scalar[field]를 각 행에 type대로 스탬프 (int=Number, string=String). */
function stampKeys(
  row: Row,
  injectKeys: NonNullable<PipelineChain['injectKeys']>,
  keyBag: KeyBag,
): Row {
  const stamped: Row = { ...row };
  for (const inj of injectKeys) {
    const raw = keyBag[inj.from]?.scalar?.[inj.field];
    stamped[inj.field] = inj.type === 'int' ? Number(raw) : String(raw);
  }
  return stamped;
}

/** exportKey: 출력행 중 WorkingTag==='A' && Number(field)>0 첫 행의 field를 스칼라로 (화면3 savedA 패턴). */
function extractScalar(rows: Row[], field: string): Row {
  const found = rows.find((r) => r.WorkingTag === 'A' && Number(r[field]) > 0);
  return found ? { [field]: found[field] } : {};
}

/**
 * 선언형 ORDERED N-체인 저장 실행기 (스펙 §4.1).
 * reg.chainPipeline을 배열 순서대로 실행하며 keyBag으로 전방 키스레딩.
 * 각 체인은 기존 execWriteChain 원자로 실행(트랜잭션/후속생략/화이트리스트 그대로).
 */
export async function runPipeline(
  executor: WriteChainRunner,
  reg: MetaCrudRegistry,
  payloads: { master?: Row[]; detail?: Row[] },
  userSeq: number,
  seedKeyBag: KeyBag = {},
): Promise<PipelineResult> {
  const pipeline = reg.chainPipeline ?? [];
  // ★ 혼합 저장 차단 선검사(ARCH-01 B안) — 첫 체인을 돌리기 **전에** 원본 페이로드 전부를 본다.
  //   execWriteChain에도 같은 가드가 있지만 거기서만 막으면 "마스터는 커밋되고 디테일에서 400"이
  //   되어 원자성이 깨진다(예: master=[A] / detail=[U,A]). 여기서 먼저 던져 한 건도 쓰지 않는다.
  //   ※ source가 {fromChainOutput}인 체인은 검사 대상이 아니다 — 그 행들은 사용자 페이로드가 아니라
  //     Check SP 출력이라 A/U 혼재가 정상이다. (현재 5개 화면 레지스트리 중 사용처 0건)
  assertNoMixedNewAndExisting(payloads.master ?? [], {
    screenKey: reg.screenKey,
    payload: 'master',
  });
  assertNoMixedNewAndExisting(payloads.detail ?? [], {
    screenKey: reg.screenKey,
    payload: 'detail',
  });
  // 부모키 사전 시드(화면3 selectedProcSeq 등): 채번 export 없이 기존 부모를 전방 스레드.
  const keyBag: KeyBag = { ...seedKeyBag };
  const results: Record<string, WriteChainResult> = {};

  for (const chain of pipeline) {
    // 1. source 해석
    const sourceRows = resolveSource(chain.source, payloads, keyBag);
    // 행 없음 스킵: source 0행이면 그 체인 실행 생략 (masterResult=null 동등)
    if (sourceRows.length === 0) continue;

    // 2. injectKeys 스탬프
    const stampedRows = chain.injectKeys
      ? sourceRows.map((row) => stampKeys(row, chain.injectKeys!, keyBag))
      : sourceRows;

    // 3. 기존 원자로 실행
    const res = await executor.execWriteChain(
      reg,
      chain.key,
      stampedRows,
      userSeq,
    );
    results[chain.key] = res;
    // 5. 실패 즉시 중단 (지금까지 결과 + 실패 체인 반환)
    if (!res.ok) return { ok: false, results };

    // 4. export (채번 없음(U-마스터 등) 시 시드된 부모키를 덮어쓰지 않는다 — 화면3 parity)
    if (chain.exportKey) {
      const scalar = extractScalar(res.rows, chain.exportKey.field);
      if (Object.keys(scalar).length > 0) {
        keyBag[chain.key] = { ...keyBag[chain.key], scalar };
      }
    }
    if (chain.exportRows) {
      keyBag[chain.key] = { ...keyBag[chain.key], rows: res.rows };
    }
  }

  return { ok: true, results };
}
