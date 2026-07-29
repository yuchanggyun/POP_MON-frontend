// BOMHub MRP 쓰기 체인 — 원화면 K-WF(체크→본처리, TransactionType 143001/143002) 재현.
// POPNEW pop-work-entry.write.util.ts 패턴 이식 (2026-07-06 검증 완료본).
// 체인/SP 계약 실측: docs/erp-mrp-web/probes/agent2_write_sps.md, agent4_control_events.md §5.
// 게이트: MRP_WRITE_ENABLED === 'true' 일 때만 execWriteChain 실행 가능.
import { sql } from './db.mjs';
import { escapeXml } from './ksXml.mjs';
// [sl-parts-auto Phase3 Task3] 출고확정 게이트 — slPartsAutoRun.mjs가 execInvoiceCreateChain을
// 이 파일에서 import하는 기존 순환과 대칭(circular import, ESM 함수 선언 hoist로 안전 — 두 바인딩
// 모두 함수 호출 시점에만 참조되고 모듈 최상위 평가 시점엔 쓰이지 않는다). node --test로 로드 검증됨.
import { isPartsAutoDelvWriteEnabled, isPartsAutoBillWriteEnabled } from './slPartsAutoRun.mjs';

export const MRP_PGM_SEQ = 2003695;
/** _SCAOpenXmlToTemp가 DataBlock2 스키마를 찾는 서비스 (쓰기 SP 10종 전원 소속 — agent2 §0.1) */
export const MRP_WRITE_SERVICE_SEQ = 2003182;

/**
 * 쓰기 체인 정의 — 원화면 KWF 실측 (agent4 §5.1).
 * 2003183.M6 MRP확정   : ConCheck(143001) → MrpCon(143002)
 * 2003183.M4 생성내역삭제: InfoCheck → InfoUpdate(5테이블 DELETE + PBOM MRPYN 해제)
 * 2003183.M8 자재집계삭제: ItemCheck → ItemDelete(3테이블 DELETE + MRPYN 해제)
 * 2003182.M13 집계저장  : ItemUpdate 단독 (FixQty 배분 + 행별 IsCfm/IsCfmUser)
 * 2003182.M29 권고량계산: StkQtySum 단독 (미확정 행 수량 재계산 — 결과 recordset 없음)
 */
export const MRP_WRITE_CHAINS = {
  itemSave: [{ sp: 'EVDM_SPDBomHubMRPItemUpdate', input: 'original' }],
  mrpConfirm: [
    { sp: 'EVDM_SPDBomHubMRPItemMrpConCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPItemMrpCon', input: 'previous' },
  ],
  mrpDelete: [
    { sp: 'EVDM_SPDBomHubMRPInfoCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPInfoUpdate', input: 'previous' },
  ],
  itemDelete: [
    { sp: 'EVDM_SPDBomHubMRPItemCheck', input: 'original' },
    { sp: 'EVDM_SPDBomHubMRPItemDelete', input: 'previous' },
  ],
  stkQtySum: [{ sp: 'EVDM_SPDBomHubMRPItemStkQtySum', input: 'original' }],
};

/** 쓰기 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용) */
export const MRP_WRITE_SP_WHITELIST = new Set(
  Object.values(MRP_WRITE_CHAINS).flatMap((chain) => chain.map((s) => s.sp)),
);

/** env 게이트 — 미설정/그 외 값 전부 차단 */
export function isWriteEnabled() {
  return process.env.MRP_WRITE_ENABLED === 'true';
}

/**
 * 단일 행 직렬화 — _SCAOpenXmlToTemp CommonHeader(WorkingTag, IDX_NO, DataSeq, Selected, Status,
 * Result, ROW_IDX)를 채우고 지정 블록명(<DataBlock1>/<DataBlock2>)으로 감싼다. null/undefined는
 * 요소 생략(NULL 매핑). buildWriteEnvelope/buildMultiBlockWriteEnvelope 공용 — 직렬화 규칙 단일화.
 * i는 블록 내 0-based 인덱스(IDX_NO/DataSeq=i+1, ROW_IDX=i는 블록별 독립 채번).
 */
function _serializeRow(blockName, row, i) {
  const merged = {
    WorkingTag: 'A', IDX_NO: i + 1, DataSeq: i + 1,
    Selected: 1, Status: 0, Result: '', ROW_IDX: i,
    ...row,
  };
  const inner = Object.entries(merged)
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`)
    .join('');
  return `<${blockName}>${inner}</${blockName}>`;
}

/**
 * DataBlock2 행 직렬화 — 각 행을 <DataBlock2>로 감싼 단일블록 봉투. (동작 불변 — _serializeRow 위임.)
 */
// blockName은 additive 옵션(기본 'DataBlock2' — 기존 전 호출부 무변경). SP가 소비하는 블록명은
// `_SCAOpenXmlToTemp(…, '<블록명>', '#temp')` 인자로 정해지며 화면마다 다르다. 불일치 시 OPENXML이
// 0행을 파싱해 임시테이블이 비고, `IF EXISTS(… WorkingTag='A')`가 거짓이 되어 **쓰기가 일어나지
// 않은 채 성공처럼 커밋된다**(조용한 무동작). SCM 출장검사(2000061)는 'DataBlock1'을 쓴다 —
// 근거: docs/scm-web/probes/exam_reg_write_contract.md §6.
export function buildWriteEnvelope(rows, blockName = 'DataBlock2') {
  return `<ROOT>${rows.map((row, i) => _serializeRow(blockName, row, i)).join('')}</ROOT>`;
}

/**
 * 다중블록 쓰기 봉투 — 헤더 DataBlock1 + 라인 DataBlock2를 한 <ROOT>에 함께 싣는다(1125 저장 K-WF가
 * 소비하는 구조, probe §2.1/§2.3/§2.4). blocks = { DataBlock1: rows1, DataBlock2: rows2 }.
 * 각 블록은 DataSeq/IDX_NO/ROW_IDX를 블록 내부에서 1(0)부터 독립 채번한다(_SPUORDPOReqCheck/ItemCheck의
 * `@Seq + DataSeq` 채번식이 블록별 DataSeq에 의존 — SP 소스 실측). 블록 직렬화 순서 = 객체 삽입 순서.
 * 빈/누락 블록(rows undefined)은 생략. 행 직렬화 규칙은 buildWriteEnvelope와 완전 동일(_serializeRow 공용).
 */
export function buildMultiBlockWriteEnvelope(blocks) {
  const parts = [];
  for (const [blockName, rows] of Object.entries(blocks)) {
    (rows ?? []).forEach((row, i) => parts.push(_serializeRow(blockName, row, i)));
  }
  return `<ROOT>${parts.join('')}</ROOT>`;
}

/** SP 결과 행을 다음 SP 입력 행으로 변환 — Date→YYYYMMDD(로컬), null 제거 */
export function recordsToRows(records) {
  return records.map((r) => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      if (v === null || v === undefined) continue;
      if (v instanceof Date) {
        const y = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        out[k] = `${y}${m}${d}`;
      } else if (typeof v === 'number' || typeof v === 'string') {
        out[k] = v;
      } else {
        out[k] = String(v);
      }
    }
    return out;
  });
}

/** Status != 0 행 존재 여부 (실패 판정) */
export function hasErrorRows(rows) {
  return rows.some((r) => Number(r.Status ?? 0) !== 0);
}

/** 첫 실패 행의 Result 메시지 (없으면 기본 문구) */
export function firstErrorMessage(rows) {
  const bad = rows.find((r) => Number(r.Status ?? 0) !== 0);
  return bad?.Result || '저장이 거부되었습니다 (원인 미상 — Status≠0).';
}

/**
 * 쓰기 체인 실행 공통 코어 — 서비스/PgmSeq/화이트리스트/로그태그를 cfg로 주입받는 파라미터화 러너.
 * 전 단계를 단일 트랜잭션으로 감싸고(원화면 K-WF 143001/143002 재현), 어느 단계든 Status≠0 행이
 * 나오면 ROLLBACK 후 해당 행(메시지)을 반환. 스칼라 @WorkingTag은 cfg.scalarWorkingTag(기본 '')를
 * 보낸다 — 대부분 화면은 ''(행별 A/U/D/'U'는 buildWriteEnvelope의 per-row WorkingTag로 실림)이지만,
 * mrpItemSave처럼 SP가 스칼라 `IF @WorkingTag='M'` 게이트로 배치 여부를 결정하는 경우 체인이 'M'을 지정한다.
 * 주의: StkQtySum·InfoUpdate 등 성공 경로가 빈/무 recordset인 SP는 마지막 단계일 때만 성공 처리.
 * @param {object} cfg - { serviceSeq, pgmSeq, whitelist:Set, logTag, chainKey, scalarWorkingTag? }
 * @param {Array<{sp:string,input:'original'|'previous',serviceSeq?:number}>} steps - step.serviceSeq가
 *   있으면 그 스텝의 `@ServiceSeq`만 override한다(additive — cfg.serviceSeq는 미지정 스텝의 폴백으로 그대로
 *   남는다). K-WF는 스텝마다 그 SP가 소속된 서비스(ProcessServiceSeq)를 넘기므로(ref_kwf_per_step_serviceseq),
 *   체인 전체에 평면 serviceSeq를 바인딩하면 부수 SP가 남의 스키마로 DataBlock을 해석한다 — SCM
 *   WR(2002609) 체인처럼 스텝별 서비스가 갈리는 경우 이 필드로 명시한다(docs/scm-web/probes/wr_save_contract.md §2).
 */
async function _runChain(pool, cfg, steps, rows, userSeq) {
  const { serviceSeq, pgmSeq, whitelist, logTag, chainKey } = cfg;
  // 봉투 블록명 — additive(미지정 시 'DataBlock2'로 기존 도메인 전부 무회귀). buildWriteEnvelope 주석 참조.
  const blockName = cfg.blockName ?? 'DataBlock2';
  const scalarWorkingTag = cfg.scalarWorkingTag ?? '';
  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    const originalXml = buildWriteEnvelope(rows, blockName);
    let prevRows = rows;
    let lastRows = [];
    for (const step of steps) {
      if (!whitelist.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const xml = step.input === 'original' ? originalXml : buildWriteEnvelope(prevRows, blockName);
      // additive override — 미지정 스텝은 cfg.serviceSeq(체인 기본값) 그대로 사용(무변경 경로).
      const stepServiceSeq = step.serviceSeq ?? serviceSeq;
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, stepServiceSeq);
      req.input('WorkingTag', sql.NVarChar(10), scalarWorkingTag);
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, pgmSeq);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[${logTag}] ${chainKey}/${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;
      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[${logTag}] ${chainKey}/${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }
      prevRows = recordsToRows(records);
      if (prevRows.length === 0) {
        const isLastStep = step === steps[steps.length - 1];
        if (!isLastStep) {
          // Check SP는 입력 행을 그대로 echo한다 (SELECT * FROM #temp — agent2 §2 ItemCheck/
          // §5 MrpConCheck/§8 InfoCheck). 따라서 입력이 비어있지 않은 한 여기 도달 불가(오늘
          // 기준 unreachable) — 향후 SP 변경으로 Check가 빈 recordset을 반환하게 되면
          // silent-success(빈 결과인 채 commit) 대신 롤백되도록 하는 방어 가드.
          throw new Error(`쓰기 체인 이상: ${step.sp} 결과 0행 — 후속 단계 미실행 (롤백)`);
        }
        break; // 마지막 단계의 빈/무 recordset(StkQtySum·InfoUpdate 성공경로)은 정상 완료
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

/**
 * MRP 쓰기 체인 실행 (/bom-hub-mrp) — MRP_WRITE_ENABLED 게이트 후 공통 코어에 위임.
 * 시그니처/동작 불변(회귀 가드): 서비스=MRP_WRITE_SERVICE_SEQ, PgmSeq=MRP_PGM_SEQ, 로그태그 mrp-write.
 */
export async function execWriteChain(pool, chainKey, rows, userSeq) {
  if (!isWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (MRP_WRITE_ENABLED).');
  }
  const chain = MRP_WRITE_CHAINS[chainKey];
  if (!chain) throw new Error(`알 수 없는 쓰기 액션: ${chainKey}`);
  return _runChain(
    pool,
    { serviceSeq: MRP_WRITE_SERVICE_SEQ, pgmSeq: MRP_PGM_SEQ, whitelist: MRP_WRITE_SP_WHITELIST, logTag: 'mrp-write', chainKey },
    chain,
    rows,
    userSeq,
  );
}

// ===========================================================================
// BUYREQ 쓰기 체인 (화면 2003497 BOMHub조회_일괄품의_EVDM) — 인라인 쓰기 3종.
// 계약 실측: docs/erp-buyreq-web/probes/screen_2003497.md §4.1/§4.2/§4.3.
// 게이트: BUYREQ_WRITE_ENABLED === 'true' 일 때만 execWriteChainCfg 실행 가능(기본 OFF).
// 이 태스크는 러너 파라미터화 + 체인 메타데이터만 정의한다. 필드 화이트리스트/WorkingTag
// 서버강제는 Task 9. 행은 caller가 이미 per-row WorkingTag를 실은 채 도착한다. 스칼라 @WorkingTag은
// 체인별 scalarWorkingTag(기본 '')로 러너가 전송한다 — mrpItemSave만 'M'(SP 스칼라 게이트 통과용).
// ===========================================================================

export const BUYREQ_PGM_SEQ = 2003497;

/** env 게이트 — 미설정/그 외 값 전부 차단(기본 OFF) */
export function isBuyReqWriteEnabled() {
  return process.env.BUYREQ_WRITE_ENABLED === 'true';
}

/**
 * 쓰기 체인 정의 — probe §4 확정. 각 체인은 { serviceSeq, pgmSeq, steps }.
 * (WorkingTag 주석은 Task 9 강제용 참조 — 러너에는 적용하지 않는다. 행이 이미 태그를 싣고 온다.)
 */
export const BUYREQ_WRITE_CHAINS = {
  // §4.1 구매-생산여부저장: 단일 SP, per-row WorkingTag='U'(Task 9 강제), 키 BomOrderSeq/Serl.
  //       MRP 집계 완료행은 SP 내부에서 원장값 원복 후 차단(실테이블 미변경).
  procSave: { serviceSeq: 2002876, pgmSeq: 2003497, steps: [{ sp: 'evdm_SPDPBOMProcSave', input: 'original' }] },
  // §4.2 MRP자재집계실행: 단일 SP. SP가 스칼라 `IF @WorkingTag='M'` 게이트로 배치 생성 여부를 결정하므로
  //       스칼라 @WorkingTag='M'을 명시 주입한다(Task 11 .226 실증: 스칼라 ''면 "처리할 데이터가 없습니다"로 무배치).
  //       입력 BizUnit/OrderInfoSeq 다중, Status='9999'는 경고, 사급 품목 존재 시 SP 내부 2번째 배치.
  mrpItemSave: { serviceSeq: 2003182, pgmSeq: 2003497, scalarWorkingTag: 'M', steps: [{ sp: 'EVDM_SPDBomHubMRPItemSave', input: 'original' }] },
  // §4.3 수주정보저장: KWF 2002725 m3를 SP직결로 재현 = Check→Save. serviceSeq=2002728
  //       (ProcessServiceSeq, SP 소속 서비스 — KWF 래퍼 2002725 아님). per-row WorkingTag=그리드 A/U/D 보존.
  orderInfoSave: {
    serviceSeq: 2002728, pgmSeq: 2003497,
    steps: [
      { sp: 'EVDM_SPDSpecOrderInfoCheck', input: 'original' },
      { sp: 'EVDM_SPDSpecOrderInfoSave', input: 'previous' },
    ],
  },
};

/** BUYREQ 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 4종) */
export const BUYREQ_WRITE_SP_WHITELIST = new Set(
  Object.values(BUYREQ_WRITE_CHAINS).flatMap((c) => c.steps.map((s) => s.sp)),
);

/**
 * 설정 주입형 쓰기 체인 실행 — 체인 맵(chainsCfg)에서 chainKey를 찾아 그 서비스/PgmSeq로 공통 코어 실행.
 * 게이트는 opts.gateFn(기본 isBuyReqWriteEnabled) 통과 후 위임 — 체인셋별로 게이트를 분리(교차오염 방지).
 * 화이트리스트는 chainsCfg에서 파생(체인에 없는 SP는 실행 불가).
 * @param {object} [opts] - { gateFn?:()=>boolean, gateLabel?:string } — 기본값=기존 BUYREQ 게이트(무회귀).
 *   POREQ write API(Task 11)는 { gateFn: isPoReqWriteEnabled, gateLabel: 'POREQ_WRITE_ENABLED' }를 주입한다.
 */
export async function execWriteChainCfg(pool, chainsCfg, chainKey, rows, userSeq, opts) {
  const gate = opts?.gateFn ?? isBuyReqWriteEnabled;
  const gateLabel = opts?.gateLabel ?? 'BUYREQ_WRITE_ENABLED';
  if (!gate()) throw new Error(`쓰기 경로가 비활성화되어 있습니다 (${gateLabel}).`);
  const chain = chainsCfg[chainKey];
  if (!chain) throw new Error(`알 수 없는 쓰기 액션: ${chainKey}`);
  const whitelist = new Set(Object.values(chainsCfg).flatMap((c) => c.steps.map((s) => s.sp)));
  return _runChain(
    pool,
    {
      serviceSeq: chain.serviceSeq, pgmSeq: chain.pgmSeq, whitelist,
      logTag: opts?.logTag ?? 'buyreq-write', chainKey,
      scalarWorkingTag: chain.scalarWorkingTag ?? '',
      // 체인이 blockName을 명시하면 그 블록으로 봉투를 만든다(미지정 = 'DataBlock2', 기존 무회귀).
      blockName: chain.blockName,
    },
    chain.steps,
    rows,
    userSeq,
  );
}

// ===========================================================================
// POREQ 쓰기 체인 (화면 1125 구매요청입력 FrmPUORDPOReq) — 라이브저장 m12 = svc 2222 m2 K-WF.
// 계약 실측: docs/erp-buyreq-web/probes/screen_1125_poreq.md §2.
// 게이트: POREQ_WRITE_ENABLED === 'true' 일 때만(기본 OFF). write API(Task 11)가
// execWriteChainCfg(..., { gateFn: isPoReqWriteEnabled, gateLabel: 'POREQ_WRITE_ENABLED' })로 주입.
//
// ⚠ 봉투 구조 편차(Task 11 결정 필요): §2.1 K-WF는 헤더=DataBlock1(_TPUORDPOReq, 1행)·라인=
//   DataBlock2(_TPUORDPOReqItem, N행)의 다중블록 봉투를 전 스텝에 전달한다(§2.3 헤더 SP는 DataBlock1
//   소비, §2.4 라인 SP는 DataBlock2 소비). 현 buildWriteEnvelope/_runChain은 단일 rows→DataBlock2만
//   생성하므로 라이브 저장은 이 러너 그대로는 성립하지 않는다. 본 태스크는 체인 메타/게이트만 정의
//   (fake driver control-flow 검증) — 다중블록 봉투 확장은 Task 11에서 설계(추측 구현 금지).
// ===========================================================================

export const POREQ_PGM_SEQ = 1125;

/** env 게이트 — 미설정/그 외 값 전부 차단(기본 OFF) */
export function isPoReqWriteEnabled() {
  return process.env.POREQ_WRITE_ENABLED === 'true';
}

/**
 * 1125 m12 저장 = svc 2222 m2 K-WF 10스텝(§2.1) 재현. Lua 3스텝(ord1 헤더표식/ord4 채번 POReqSeq
 * 블록간 브리지/ord9 출력표식) 제외 → 실행 SP 7종. 순서 = ord 2→3→5→6→7→8→10:
 *   _SCOMConfirmDelete(확정삭제) → _SPUORDPOReqCheck(헤더체크+채번) → _SPUORDPOReqItemCheck(라인체크)
 *   → _SPUORDPOReqSave(헤더저장) → _SPUORDPOReqItemSave(라인저장) → _SCOMSourceDailySave(진행연결)
 *   → _SCOMConfirmCreate(확정생성). 단일 tx(ord1 BEGIN / ord10 COMMIT).
 * 전 스텝 input='original': K-WF는 동일 봉투를 각 SP에 전달하고(previous-recordset 핸드오프 아님),
 *   ord4 Lua가 채번 POReqSeq를 DataBlock1 출력→DataBlock2 입력으로 브리지할 뿐(§2.1).
 * scalarWorkingTag 미지정: 전 Save SP가 per-row `WHERE WorkingTag='A/U/D'` 구조(스칼라 게이트 없음,
 *   §5 판정①) → 러너 기본 '' 전송, 행별 A(생성)/U/D는 buildWriteEnvelope의 per-row WorkingTag로 실림.
 * 채번은 SP 내부(_SCOMCreateNo/_SCOMCreateSeq, §2.2).
 */
export const POREQ_WRITE_CHAINS = {
  create: {
    serviceSeq: 2222, pgmSeq: 1125,
    steps: [
      { sp: '_SCOMConfirmDelete', input: 'original' },
      { sp: '_SPUORDPOReqCheck', input: 'original' },
      { sp: '_SPUORDPOReqItemCheck', input: 'original' },
      { sp: '_SPUORDPOReqSave', input: 'original' },
      { sp: '_SPUORDPOReqItemSave', input: 'original' },
      { sp: '_SCOMSourceDailySave', input: 'original' },
      { sp: '_SCOMConfirmCreate', input: 'original' },
    ],
  },
};

/** POREQ 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 7종) */
export const POREQ_WRITE_SP_WHITELIST = new Set(
  Object.values(POREQ_WRITE_CHAINS).flatMap((c) => c.steps.map((s) => s.sp)),
);

// ── 진행연결(_TCOMSourceDaily) 상수 (probe poreq_sourcedaily_linkage.md §3/§6 실측) ──
/** ord8 _SCOMSourceDailySave가 DataBlock1 OPENXML WITH 스키마를 찾는 서비스(§6.1). 2222 넘기면
 *  헤더(_TPUORDPOReq) 스키마로 해석돼 원천컬럼 부재 → 이 스텝만 3181 바인딩. */
export const SOURCE_DAILY_SERVICE_SEQ = 3181;
/** 원천 BOM 오더 테이블(evdm_TPDSpecBomOrderBuyReq)의 _TCOMProgTable ProgTableSeq(상수). */
const FROM_TABLE_SEQ_BOMORDER = 2000006;
/** 대상 구매요청 라인 테이블(_TPUORDPOReqItem)의 ProgTableSeq(상수). */
const TO_TABLE_SEQ_POREQITEM = 12;

// ── 확정 브라켓(ord2/ord10) 상수 (Task 18 .226 실측 — poreq_netzero_write.md §9) ──
/** ord2/ord10 확정 SP(`_SCOMConfirmDelete`/`_SCOMConfirmCreate`)가 DataBlock1 OPENXML WITH 스키마를
 *  찾는 서비스. 2222(=POReq 헤더 스키마)를 넘기면 확정 컬럼(CfmSeq/CfmSerl/CfmSubSerl/CfmSecuSeq/
 *  CfmCode/IsAuto)이 #temp에 없어 SP 본문이 `Invalid column name 'CfmSeq'`로 폭발한다(§9.1 재현).
 *  2609 = K-WF `_TCAServiceMethodKWF`(svc 2222 m2) ord2/ord10의 ProcessServiceSeq 실측(§9.2). */
export const CONFIRM_SERVICE_SEQ = 2609;
/** 확정 대상 테이블 — `_TCOMConfirmPgm(PgmSeq=1125) → _TCOMConfirmDef → _TCOMConfirmTable
 *  .ConfirmTableName` 실측값(§9.2). 확정레코드는 `_TPUORDPOReq_Confirm`에 기록된다. */
const CONFIRM_TABLE_NAME = '_TPUORDPOReq';

/**
 * 스텝별 `@ServiceSeq` 오버라이드 — K-WF `_TCAServiceMethodKWF`(svc 2222 m2)의 **ProcessServiceSeq**
 * 실측(§9.2). K-WF 엔진은 스텝마다 그 SP가 소속된 서비스를 @ServiceSeq로 넘기므로, 체인 전체에
 * 평면 2222를 바인딩하면 부수 SP(확정·진행연결)가 남의 스키마로 DataBlock1을 해석한다.
 * 미등재 스텝(ord3·5·6·7 = POReq 헤더/라인 Check·Save)은 체인 기본 serviceSeq(2222)를 유지한다 —
 * 이 4종은 2222 스키마로 정상 동작함이 실측 완료(§1.2/§2 대문자 STDUnitSeq 정정 후 해피패스 PASS).
 * (K-WF 원본은 ord3·5·6·7에 2357을 넘기나, 2222 스키마로 검증된 현 경로를 바꾸지 않는다 — §9.5 concern.)
 */
export const POREQ_STEP_SERVICE_SEQ = {
  _SCOMConfirmDelete: CONFIRM_SERVICE_SEQ, // ord2
  _SCOMSourceDailySave: SOURCE_DAILY_SERVICE_SEQ, // ord8
  _SCOMConfirmCreate: CONFIRM_SERVICE_SEQ, // ord10
};

// ── [E2] 라인 NOT NULL 센티널 서버기본값 (Task 20 `.206` 실측 — poreq_netzero_write.md §11.1) ──
//
// `.206` `_TPUORDPOReqItem`은 NOT NULL(기본값 없음) **17열**이고 그중 SP `_SPUORDPOReqItemSave`
// A-branch INSERT가 스스로 채우는 것은 다음뿐이다(SP 소스 실측 — 웹은 손댈 필요 없음):
//   · 서버주입 리터럴: CompanySeq=@CompanySeq, IsStop='', StopDate='', StopEmpSeq=0, StopRemark=''
//     (nchar 컬럼이라 ''는 공백패딩으로 저장 → 실데이터 센티널 `IsStop=' '`·`StopDate='        '`와 일치)
//   · NULL 가드: `ISNULL(PJTSeq,0)`, `ISNULL(BOMSerl,0)`
//   · 체인 공급: POReqSeq/POReqSerl(ord4·Serl 브리지)
//   · 웹 필수바인딩: ItemSeq/UnitSeq/Qty/StdUnitSeq/StdUnitQty
// 남는 **미바인딩 NOT NULL = 4열**: MakerSeq, DelvDate, SMInOutType, WBSSeq — 전부 SP가 `#temp`에서
// **가드 없이 그대로** SELECT하므로(`MakerSeq = B.MakerSeq` 식), XML 요소가 없으면 NULL이 그대로
// INSERT로 흘러 NOT NULL 위반이 난다(`.206` 실측: `Cannot insert the value NULL into column 'MakerSeq'`).
//
// 이 4열 중 **센티널(무의미 0)로 판정된 2열만** 여기서 서버기본값으로 채운다 — `.206` 실데이터 근거:
//   · MakerSeq = 0 → 878,876 / 878,957 (**99.99%**)
//   · WBSSeq   = 0 → 878,957 / 878,957 (**100%**)
// 나머지 2열(DelvDate=실납기, SMInOutType=내수/직수입/내자/외자 조달구분)은 **업무값**이라 센티널이
// 없다 → 지어내지 않고 API 경계(pages/api/pu-poreq/write.ts)에서 **필수 → 400**으로 강제한다.
//
// ⚠ `.226`(개발DB)엔 이 NOT NULL 제약이 없어 이 결함 클래스를 구조적으로 잡지 못한다(§10.5).
export const POREQ_ITEM_SENTINEL_DEFAULTS = Object.freeze({ MakerSeq: 0, WBSSeq: 0 });

/**
 * 라인 센티널 서버기본값 적용 — **값이 없을 때만**(undefined/null/'') 채운다. 공급된 값은 절대
 * 덮어쓰지 않는다(사용자가 실제 Maker/WBS를 고른 경우 보존). 원본을 변형하지 않고 새 객체를 반환한다.
 * 클라이언트(`toWriteItem`)가 빈값을 드롭하든 API `coerce`가 ''로 남기든 양쪽 shape 모두 흡수한다.
 * @param {object} item - write API가 좁힌 라인(또는 lib 직접호출 shape)
 * @returns {object} 센티널이 채워진 새 라인
 */
export function applyItemSentinelDefaults(item) {
  const out = { ...(item ?? {}) };
  for (const [key, sentinel] of Object.entries(POREQ_ITEM_SENTINEL_DEFAULTS)) {
    const cur = out[key];
    if (cur === undefined || cur === null || cur === '') out[key] = sentinel;
  }
  return out;
}

/**
 * 진행연결 링크행 생성 — 생성된 구매요청 라인 1건당 `_TCOMSourceDaily` 1행(§6.3 C1 확정 봉투).
 * STEP 0 판정=CASE 2(.226 실측): 웹 점프조회(evdm_SPDPBOMJumpQuery) 출력 51열엔 SourceType/SourceSeq/
 * SourceSerl가 없고 BomOrderSeq/BomOrderSerl(원천 BOM 오더 키)만 있으므로, From 링크는 BomOrderSeq/Serl
 * 에서 취한다. FromTableSeq는 상수 2000006, ToTableSeq=12(상수), To키(ToSeq/ToSerl)는 채번 확정 후의
 * poReqSeq/라인 POReqSerl(웹 직접호출은 미들티어 146002 주입기를 우회 → 웹이 직접 스탬프, §6.3 정정).
 *
 * FromSeq(=BomOrderSeq)가 양의 정수가 아닌 라인은 스킵한다 — 원천 없는(sourceless) 라인은 링크를
 * 만들지 않는다(데스크톱 A-INSERT 게이트 `FromSeq>0` §1.2와 동일, graceful). 링크행을 원 itemRows에
 * 얹지 않고 새로 만들어(fresh) 반환하므로 ItemSave(ord7)가 소비하는 DataBlock2엔 From* 필드가 새지
 * 않는다(격리). FromAmt/FromVAT/PrevFromTableSeq는 상수 0 — §1.4 빈값 정규화로 안전(파리티 한계는
 * report §concern: 정확 금액/다단계 PrevFrom은 경로 b `_SCOMSourceDailyJumpQuery` 필요).
 * @param {object[]} itemRows - 채번(POReqSeq)·Serl 브리지가 끝난 라인들(POReqSerl/Qty/STDUnitQty/BomOrder* 보유)
 * @param {number} poReqSeq - 채번된 구매요청 코드(ToSeq)
 * @returns {object[]} DataBlock1 링크행(각 §6.3 필드셋, WorkingTag='A')
 */
export function buildSourceDailyRows(itemRows, poReqSeq) {
  const out = [];
  for (const it of itemRows ?? []) {
    const fromSeq = Number(it.BomOrderSeq);
    if (!Number.isInteger(fromSeq) || fromSeq <= 0) continue; // sourceless 라인 스킵(§1.2)
    const qty = it.Qty ?? 0;
    // [E3] 라인의 기준단위수량 키는 `.206` 스키마 케이싱 `StdUnitQty`(소문자 Std)다. 점프출력 shape
    // (대문자 `STDUnitQty`)로 직접 호출되는 경로를 위해 폴백 유지 — 링크행 FromSTDQty/ToSTDQty가
    // 조용히 0으로 떨어지는 것을 방지(3181 DataBlock1은 nullable = silent 클래스).
    const stdQty = it.StdUnitQty ?? it.STDUnitQty ?? 0;
    out.push({
      WorkingTag: 'A',
      FromTableSeq: FROM_TABLE_SEQ_BOMORDER,
      FromSeq: fromSeq,
      FromSerl: Number(it.BomOrderSerl) || 0,
      FromSubSerl: 0,
      ToTableSeq: TO_TABLE_SEQ_POREQITEM,
      ToSeq: poReqSeq,
      ToSerl: it.POReqSerl,
      ToSubSerl: 0,
      FromQty: qty,
      FromSTDQty: stdQty,
      FromAmt: 0,
      FromVAT: 0,
      ToQty: qty,
      ToSTDQty: stdQty,
      PrevFromTableSeq: 0,
    });
  }
  return out;
}

/**
 * 확정생성(ord10) 입력행 — 생성된 구매요청 1건당 `_TPUORDPOReq_Confirm` 1행(§9.3 확정 봉투).
 * K-WF ord10은 ParametersType=146002(미들티어 주입기 경유 outputData)라 웹 직접호출은 이를 우회한다
 * → ord8 진행연결과 **같은 원리로** 웹이 확정키를 직접 스탬프한다(§6.3 정정과 동형).
 *
 * **CfmSeq = 채번된 POReqSeq**가 핵심. 공유 헤더봉투(headerRows)를 그대로 넘기면 헤더엔 `POReqSeq`만
 * 있고 `CfmSeq` 원소가 없어 2609 스키마가 CfmSeq=NULL→0으로 정규화, `CfmSeq=0` **고아 확정행**이
 * 생성된다(§9.3 C2 실측 cfm:+1). 실데이터 `_TPUORDPOReq_Confirm` 12,957행은 **고아 0건·CfmSeq=POReqSeq
 * 완전일치**(§9.2) → 고아 생성은 데스크톱 대비 명백한 오염이며 `_SCOMConfirmDelete` 주석이 지목하는
 * 병리("CfmSeq가 0인 값이 생성 됨으로서 오류가 발생")와 동일하다. 따라서 전용 Cfm행을 만든다.
 * 나머지 확정필드(CfmSecuSeq=6305/IsAuto/CfmCode/CfmDate…)는 `_SCOMConfirmCreateSub`가 확정 레지스트리
 * 에서 채운다 — 웹은 키만 넘긴다(§9.3 실측: 생성행이 실데이터 12,957행과 형태 완전일치).
 *
 * poReqSeq가 양의 정수가 아니면 **빈 배열**을 반환한다 → ord10은 0행 입력으로 무동작(고아 생성 대신
 * 안전 no-op). buildSourceDailyRows의 sourceless 스킵(§1.2)과 동일한 방어 원칙.
 * @param {number} poReqSeq - 채번된 구매요청 코드(= CfmSeq)
 * @returns {object[]} DataBlock1 확정행(0 또는 1행, WorkingTag='A')
 */
export function buildConfirmCreateRows(poReqSeq) {
  const seq = Number(poReqSeq);
  if (!Number.isInteger(seq) || seq <= 0) return [];
  return [{
    WorkingTag: 'A',
    TableName: CONFIRM_TABLE_NAME,
    CfmSeq: seq,
    CfmSerl: 0,
    CfmSubSerl: 0,
  }];
}

/**
 * 1125 구매요청 생성 체인 실행기 — svc 2222 m2 K-WF(§2.1) 전용 재현. 일반 _runChain(단일 DataBlock2,
 * previous-recordset 핸드오프)로는 불가한 두 특성을 담는다:
 *   (1) 다중블록 봉투: 헤더 1행=DataBlock1(§2.3 소비), 라인 N행=DataBlock2(§2.4 소비)를 매 스텝에 함께 전달.
 *   (2) 채번 브리지: K-WF Lua/자동전파를 웹이 명시 재현한다. SP 소스 실측 근거 —
 *       · ord4 브리지: `_SPUORDPOReqCheck`가 `UPDATE #TPUORDPOReq SET POReqSeq=@POReqSeq+DataSeq,
 *         POReqNo=@POReqNo` 후 `SELECT * FROM #TPUORDPOReq` echo. 웹은 이 echo의 POReqSeq/POReqNo를
 *         헤더+전 라인에 스탬프(라인 POReqSeq는 다음 ItemCheck의 `MAX(POReqSerl) … ON A.POReqSeq=B.POReqSeq`
 *         조인키라 필수).
 *       · Serl 브리지(판정 b): `_SPUORDPOReqItemSave` A-branch가 `INSERT … SELECT … POReqSerl … FROM
 *         #TPUORDPOReqItem`으로 XML의 POReqSerl을 **직입**(자체 MAX 재채번 없음). 채번은 오직
 *         `_SPUORDPOReqItemCheck`가 `UPDATE #TPUORDPOReqItem SET POReqSerl=@Serl+DataSeq` 후 echo →
 *         웹이 그 echo의 POReqSerl을 라인에 스탬프해야 ItemSave가 올바른 순번으로 INSERT한다.
 * 단일 tx(ord1 BEGIN / ord10 COMMIT). 어느 스텝이든 Status≠0 → 롤백 + { ok:false, rows }.
 * 빈 recordset 정책: 부수 SP(ConfirmDelete/SourceDailySave/ConfirmCreate)는 echo 계약이 달라 빈 허용
 *   (§2.5). Check 2종은 채번 무결성 가드로 echo 필수(POReqSeq/echo 없으면 throw+롤백). Save 2종은 error행만.
 * WorkingTag='A' 서버강제(호출자 태그 무시 — 생성 전용). 스칼라 @WorkingTag=''(§5 판정 — per-row 게이트).
 * @param {object} pool - mssql ConnectionPool
 * @param {{header:object, items:object[]}} payload - 헤더 1건 + 라인 N건(웹 클라이언트 전송값)
 * @param {number} userSeq - 로그인 사용자 (LastUserSeq 서버주입, 클라 전송 무시)
 * @returns {Promise<{ok:true, rows:object[], poReqSeq:number, poReqNo:string}|{ok:false, rows:object[]}>}
 */
export async function execPoReqCreateChain(pool, payload, userSeq) {
  if (!isPoReqWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (POREQ_WRITE_ENABLED).');
  }
  const { header, items } = payload;
  const steps = POREQ_WRITE_CHAINS.create.steps.map((s) => s.sp);
  const serviceSeq = POREQ_WRITE_CHAINS.create.serviceSeq; // 2222
  const pgmSeq = POREQ_WRITE_CHAINS.create.pgmSeq; // 1125

  // ord1 재현: 헤더 DataBlock1에 TableName='_TPUORDPOReq' 표식. 전 행 WorkingTag='A' 서버강제(spread 뒤 배치).
  // 헤더는 센티널 보정 불필요 — `.206` 헤더 NOT NULL 13열 중 미바인딩 0(SP `_SPUORDPOReqSave` A-branch가
  // IsStop=0/StopEmpSeq=0/StopDate=0 리터럴 + `ISNULL(UMPOReqType,0)`/`ISNULL(Remark,'')` 주입, §11.1).
  let headerRows = [{ ...header, TableName: '_TPUORDPOReq', WorkingTag: 'A' }];
  // 라인은 [E2] 센티널 서버기본값(MakerSeq/WBSSeq=0)을 먼저 채운 뒤 WorkingTag='A' 서버강제(§11.1).
  let itemRows = (items ?? []).map((it) => ({ ...applyItemSentinelDefaults(it), WorkingTag: 'A' }));
  let poReqSeq = null;
  let poReqNo = null;

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const sp of steps) {
      if (!POREQ_WRITE_SP_WHITELIST.has(sp)) {
        throw new Error(`SP not in write whitelist: ${sp}`);
      }
      // 스텝별 @ServiceSeq: 부수 SP(ord2/ord8/ord10)는 자기 서비스의 DataBlock1 스키마를 요구한다
      //   (POREQ_STEP_SERVICE_SEQ = K-WF ProcessServiceSeq 실측). 미등재 스텝(ord3·5·6·7)은 2222 유지.
      const stepServiceSeq = POREQ_STEP_SERVICE_SEQ[sp] ?? serviceSeq;
      // 봉투 특수화 — 두 부수 SP는 공유 봉투가 아니라 전용 DataBlock1을 받는다(둘 다 146002 주입기 우회분):
      //   · ord8 진행연결(_SCOMSourceDailySave): 링크행(§6.1). 이 시점 itemRows는 ord4 채번(POReqSeq)+
      //     Serl 브리지(POReqSerl)가 끝나 To키를 스탬프할 수 있다.
      //   · ord10 확정생성(_SCOMConfirmCreate): 확정행 CfmSeq=poReqSeq(§9.3). 공유 헤더봉투를 넘기면
      //     CfmSeq=0 고아 확정행이 생긴다.
      // ord2 확정삭제(_SCOMConfirmDelete)는 K-WF ord2가 ParametersType=146001(원본 inputData)이므로
      //   공유 봉투 그대로 — @ServiceSeq만 2609로 교정한다(2609 스키마는 /ROOT/DataBlock1만 읽고
      //   DataBlock2는 무시. CfmSeq 원소 부재→0 → 고아 스윕 `DELETE … WHERE CfmSeq=0`이 무동작, §9.3).
      const isSourceDaily = sp === '_SCOMSourceDailySave';
      const isConfirmCreate = sp === '_SCOMConfirmCreate';
      let xml;
      if (isSourceDaily) {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: buildSourceDailyRows(itemRows, poReqSeq) });
      } else if (isConfirmCreate) {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: buildConfirmCreateRows(poReqSeq) });
      } else {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: headerRows, DataBlock2: itemRows });
      }
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, stepServiceSeq);
      req.input('WorkingTag', sql.NVarChar(10), ''); // 스칼라 게이트 없음(§5) — 행별 WorkingTag가 구동
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, pgmSeq);
      const started = Date.now();
      const result = await req.execute(sp);
      const records = result.recordset ?? [];
      console.log(`[poreq-write] create/${sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[poreq-write] create/${sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }

      // ── ord4 브리지: 채번 POReqSeq/POReqNo를 헤더+전 라인에 전파 ──
      if (sp === '_SPUORDPOReqCheck') {
        const echo = recordsToRows(records);
        poReqSeq = echo[0]?.POReqSeq;
        poReqNo = echo[0]?.POReqNo;
        if (poReqSeq === null || poReqSeq === undefined) {
          throw new Error('구매요청 채번 실패: _SPUORDPOReqCheck echo에 POReqSeq 없음 (롤백)');
        }
        headerRows = headerRows.map((h) => ({ ...h, POReqSeq: poReqSeq, POReqNo: poReqNo }));
        itemRows = itemRows.map((it) => ({ ...it, POReqSeq: poReqSeq }));
      // ── Serl 브리지(판정 b): 채번 POReqSerl을 DataSeq 키로 매칭해 라인에 전파(리뷰 하드닝 —
      //    heap 순서 가정 제거). echo 행은 CommonHeader DataSeq를 보존해 돌아온다(SELECT * FROM
      //    #temp = 입력 행의 DataSeq 그대로 echo). itemRows[i]는 buildMultiBlockWriteEnvelope
      //    직렬화 시 블록 내 DataSeq=i+1로 채번되므로(_serializeRow), 배열 위치(echo[i])가 아니라
      //    그 DataSeq 값으로 echo를 찾아 대응시킨다. 행수 불일치/DataSeq 매칭 실패/POReqSerl 값
      //    이상은 전부 throw(→바깥 catch에서 rollback) — silent-mismatch로 잘못된 순번이 저장되는
      //    사고를 사전 차단한다.
      } else if (sp === '_SPUORDPOReqItemCheck') {
        const echo = recordsToRows(records);
        if (itemRows.length !== echo.length) {
          throw new Error(
            `쓰기 체인 이상: ItemCheck echo 매칭 실패(행수) — 입력 ${itemRows.length}행 / echo ${echo.length}행 (롤백)`,
          );
        }
        const echoByDataSeq = new Map(echo.map((e) => [Number(e.DataSeq), e]));
        itemRows = itemRows.map((it, i) => {
          const lineDataSeq = i + 1; // _serializeRow의 블록 내 DataSeq 채번(1-based)과 동일
          const matched = echoByDataSeq.get(lineDataSeq);
          if (!matched) {
            throw new Error(`쓰기 체인 이상: ItemCheck echo 매칭 실패(DataSeq=${lineDataSeq} 없음) — 롤백`);
          }
          const serl = Number(matched.POReqSerl);
          if (!Number.isInteger(serl) || serl <= 0) {
            throw new Error(
              `쓰기 체인 이상: ItemCheck echo 매칭 실패(DataSeq=${lineDataSeq} POReqSerl 값 이상: ${matched.POReqSerl}) — 롤백`,
            );
          }
          return { ...it, POReqSerl: serl };
        });
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows, poReqSeq, poReqNo };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

// ===========================================================================
// INVOICE 쓰기 체인 (화면 2002821 거래명세서입력_evdm) — 생성 전용.
// 계약 실측 권위: docs/erp-buyreq-web/probes/invoice_206_contract.md **§11**(`.206` 2026-07-16).
//   ⚠ §11이 같은 문서의 옛 절(§1.3 등)과 어긋나면 §11(실측)이 이긴다.
// 데스크톱 원본 = svc **2327**(K-WF, Layer 130002 Business) m2 「저장」의 17스텝(`_TCAServiceMethodKWF`
//   실 `OrderSeq` **2~18**, 1 없음). 그중 Lua 4스텝(ord3 채번전 표식 / ord6 채번브리지 /
//   ord16 BLANK 가드 / ord18 BLANK 종착)을 제외한 **실행 SP 13종**을 웹이 직접 스텝 호출한다.
// 게이트: INVOICE_WRITE_ENABLED === 'true' 일 때만 실행(기본 OFF).
//
// ★ 2327 vs 2328 (§1.3/§11.2): **2327은 어떤 스텝의 ProcessServiceSeq도 아니다** — 클라이언트
//   봉투(오케스트레이션) 전용이다. 데이터레이어 5스텝의 ProcessServiceSeq는 실측 전부 **2328**
//   (`데이터-거래명세서`, 131003 SP / Layer 130001) → **맵 기본값 = 2328**.
// ★ 케이싱은 §1.1(2328 DataBlock1 101열)/§1.2(2328 DataBlock2 106열) 원문 그대로 쓴다. 서비스간
//   비대칭이 실재하므로(`TotVAT`@2328 쓰기 vs `TotVat`@2327·조회출력) **다른 서비스의 케이싱을
//   유추 적용하지 않는다**(§1.4/§10.4 결함 #1 — 읽기용 정정을 쓰기에 전용하면 조용한 빈칸).
// ===========================================================================

export const INVOICE_PGM_SEQ = 2002821;

/** env 게이트 — 미설정/그 외 값 전부 차단(기본 OFF) */
export function isInvoiceWriteEnabled() {
  return process.env.INVOICE_WRITE_ENABLED === 'true';
}

/** 데이터레이어 스텝의 기본 `@ServiceSeq` — `데이터-거래명세서`(§11.2 실측 확정). */
const INVOICE_DEFAULT_SERVICE_SEQ = 2328;
/** ord2 `_SCOMCloseCheck`가 DataBlock1 OPENXML WITH 스키마를 찾는 서비스(25열, §11.7). */
const CLOSE_CHECK_SERVICE_SEQ = 2639;
/** ord9/ord14 영업집계(`_SSLDeleteInvoiceSum`/`_SSLCreateInvoiceSum`)의 서비스(DataBlock1 7열, §1.5). */
const INVOICE_SUM_SERVICE_SEQ = 4784;
/** ord2 마감종류조회(`_SCOMGetCloseTypeQuery`)의 서비스(DataBlock1 5열, §1.5). */
const CLOSE_TYPE_SERVICE_SEQ = 4960;
/** ord8 창고담당자체크(`_SLGWHStockEmpCheck`)의 서비스(DataBlock1 7열, §1.5). */
const WH_STOCK_EMP_SERVICE_SEQ = 935;

/** 대상 거래명세서 라인 테이블(`_TSLInvoiceItem`)의 `_TComProgTable.ProgTableSeq`.
 *  §11.6 **2중 확증**: 메타(ProgTableSeq=18 → `_TSLInvoiceItem`, Master `_TSLInvoice`) +
 *  실데이터(`_TCOMSourceDaily WHERE PgmSeq=2002821` → `ToTableSeq` distinct **{18} 단일**, 470,983행). */
const TO_TABLE_SEQ_INVOICEITEM = 18;
/** 확정 대상 테이블 — `_SCOMConfirmCreate`가 `<TableName>_Confirm` 동적 테이블명을 조립한다.
 *  실테이블 = `_TSLInvoice_Confirm`(176,630행). 비면 `_Confirm`이 되어 **확정행 조용한 누락**(§11.5). */
const INVOICE_CONFIRM_TABLE_NAME = '_TSLInvoice';

/** ★ ord2 `_SCOMCloseCheck` 커서 JOIN 키의 등록값 — `_TCOMClosingDefineService` 실측은
 *  **`ServiceSeq=2327 / MethodSeq=2`**(= 저장 K-WF 자신, Lua `base.serviceSeq`/`base.methodSeq`).
 *  2639가 아님에 주의(§11.3.2). */
const CLOSE_CHECK_KWF_SERVICE_SEQ = 2327;
const CLOSE_CHECK_KWF_METHOD_SEQ = 2;

/**
 * 실행 SP 13종 — 실 `OrderSeq` 순서(2→4→5→7→8→9→10→11→12→13→14→15→17). Lua 스텝 제외.
 * ⚠ 플랜 문서의 `ord` 라벨은 probe 재번호(1~17)와 실 OrderSeq(2~18)가 뒤섞여 있다 → **스텝 식별은
 *   반드시 SP명으로**(§11.2 경고).
 */
const INVOICE_CREATE_STEPS = [
  '_SCOMGetCloseTypeQuery', // ord2  마감종류 조회 (이 화면은 0행 = CloseTypeSeq 사문, §11.5)
  '_SCOMCloseCheck', // ord4  ★ 마감체크 — 전용 봉투(§11.3.5)
  '_SSLInvoiceCheck', // ord5  ★ 헤더체크 + 채번(InvoiceSeq/InvoiceNo)
  '_SSLInvoiceItemCheck', // ord7  ★ 라인체크 + Serl 채번(MAX + IDX_NO)
  '_SLGWHStockEmpCheck', // ord8  창고담당자 체크
  '_SSLDeleteInvoiceSum', // ord9  영업집계 삭제
  '_SSLInvoiceDeleteSalesBill', // ord10 매출/계산서 연동 삭제
  '_SCOMConfirmDelete', // ord11 확정 삭제
  '_SSLInvoiceSave', // ord12 ★ 헤더 저장
  '_SSLInvoiceItemSave', // ord13 ★ 라인 저장
  '_SSLCreateInvoiceSum', // ord14 영업집계 생성
  '_SCOMConfirmCreate', // ord15 ★ 확정 생성 — 전용 봉투(CfmSeq/TableName)
  '_SCOMSourceDailySave', // ord17 ★ 진행연결 — 전용 봉투 @3181
];

/** INVOICE 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 13종) */
export const INVOICE_WRITE_SP_WHITELIST = new Set(INVOICE_CREATE_STEPS);

/**
 * 스텝별 `@ServiceSeq` 오버라이드 — `_TCAServiceMethodKWF`(svc 2327 m2)의 **ProcessServiceSeq**
 * 전수 실측(§11.1/§11.2, 플랜 맵과 8/8 일치·불일치 0). 미등재 스텝은 기본값 2328.
 *
 * ⛔ **flat 금지**: 13개 SP 전부 `@ServiceSeq`를 인자로 받아 `_SCAOpenXmlToTemp`에 그대로 넘기므로
 *   (맵 불요 스텝 0건), 체인 전체에 평면 서비스를 바인딩하면 부수 SP가 남의 스키마로 DataBlock1을
 *   해석한다 — 폭발하면 다행이고(구매요청 [E1] `Invalid column name`), **조용히 버려지면 통제가
 *   무장해제된다**(§11.3.3).
 */
export const INVOICE_STEP_SERVICE_SEQ = {
  _SCOMGetCloseTypeQuery: CLOSE_TYPE_SERVICE_SEQ, // ord2  4960
  _SCOMCloseCheck: CLOSE_CHECK_SERVICE_SEQ, // ord4  2639
  _SLGWHStockEmpCheck: WH_STOCK_EMP_SERVICE_SEQ, // ord8  935
  _SSLDeleteInvoiceSum: INVOICE_SUM_SERVICE_SEQ, // ord9  4784
  _SSLCreateInvoiceSum: INVOICE_SUM_SERVICE_SEQ, // ord14 4784
  _SCOMConfirmDelete: CONFIRM_SERVICE_SEQ, // ord11 2609
  _SCOMConfirmCreate: CONFIRM_SERVICE_SEQ, // ord15 2609
  _SCOMSourceDailySave: SOURCE_DAILY_SERVICE_SEQ, // ord17 3181
};

/**
 * ord2 `_SCOMCloseCheck`(@2639) 전용 `DataBlock1` 1행 — **마감 통제**의 입력(§11.3.5).
 *
 * ★ **bare 이름으로 싣는다.** 데스크톱 Lua는 2327 봉투에 `CheckServiceSeq`/`CheckMethodSeq`를
 * 세팅하지만 SP는 `JOIN #TCOMCloseCheck C ON C.ServiceSeq=A.ServiceSeq AND C.MethodSeq=A.MethodSeq`로
 * **bare 이름만** 읽는다(소스 전문에 `CheckServiceSeq` 0회). 미들티어가 `Check` 접두어를 떼어 투영함이
 * 확증됐고(§11.4: 208스텝/47서비스 교차재현 + svc 2327 내부 대조군 m2=`Check*` vs m23=bare), 웹은
 * 미들티어를 우회하므로 **처음부터 bare 이름**으로 만든다.
 *
 * ⛔ **실패 모드가 「에러」가 아니라 「조용한 통과」다**(§11.3.3/§11.10 교훈2): `ServiceSeq`/`MethodSeq`가
 * 비면 커서 JOIN 0행 → 루프 미진입 → `Status` UPDATE 0회 → **Status=0 유지 → 전 스텝 통과 =
 * 마감 기간에도 전표 생성(회계 무결성 훼손)**. 2639 스키마(25열)에 없는 `Check*`/`CloseTypeSeq`/
 * `TableName`을 실으면 `_SCAOpenXmlToTemp`가 조용히 버려 **정확히 이 경로로 낙하**한다.
 * 따라서 커서키 원천(`InvoiceDate`/`BizUnit`)이 없으면 **throw**한다 — 통제를 조용히 열지 않는다.
 * (현재 발화 가능한 마감정의는 ClosingSeq 64 하나이고 마감등록 0건 = **휴면**이나, 「오늘 휴면」은
 *  「보내지 않아도 된다」가 아니다 — 회계가 한 달만 등록하면 코드 변경 없이 즉시 발화한다, §11.3.4.)
 *
 * 미전송 필드의 근거: `UnitSeq`/`DtlUnitSeq`는 **SP가 동적 UPDATE로 채운다**. `*Old` 계열은
 * `WorkingTag='A'`면 SP가 Old 루프를 건너뛴다. ⛔ `JourMethod`는 **2639 스키마 밖인데 SP가 별도
 * `OPENXML … WITH (JourMethod INT)`로 직접 읽어** `4030004`(일괄전표분개)면 이 체인에 존재하지 않는
 * `#TCOMClosingInfo`를 참조한다 → **전송 자체가 금지**.
 * @param {object} header - 웹 전송 헤더(InvoiceDate/BizUnit/DeptSeq 소지)
 * @returns {object[]} DataBlock1 1행
 */
export function buildInvoiceCloseCheckRows(header) {
  const h = header ?? {};
  const date = String(h.InvoiceDate ?? '').trim();
  if (!/^\d{8}$/.test(date)) {
    throw new Error(
      `마감체크 입력 이상: 헤더 InvoiceDate가 YYYYMMDD가 아님(${JSON.stringify(h.InvoiceDate)}) — `
      + '마감 판정 원천이 비면 통제가 조용히 통과하므로 저장을 중단한다 (롤백)',
    );
  }
  const bizUnit = Number(h.BizUnit);
  if (!Number.isInteger(bizUnit) || bizUnit <= 0) {
    throw new Error(
      `마감체크 입력 이상: 헤더 BizUnit이 양의 정수가 아님(${JSON.stringify(h.BizUnit)}) — `
      + '마감정의(ClosingSeq 60/63/64)의 UnitSeq 원천이므로 저장을 중단한다 (롤백)',
    );
  }
  const deptSeq = Number(h.DeptSeq);
  return [{
    WorkingTag: 'A',
    ServiceSeq: CLOSE_CHECK_KWF_SERVICE_SEQ, // 2327 — 커서 JOIN 키(등록값). CheckServiceSeq 아님
    MethodSeq: CLOSE_CHECK_KWF_METHOD_SEQ, // 2
    Date: date, // → ClosingDate
    DateYM: date.slice(0, 6), // → ClosingYM (미전송 시 SP가 LEFT(Date,6) 폴백하나 명시)
    BizUnit: bizUnit, // → UnitSeq (ClosingSeq 60/63/64 전부 Level1DataBlock='BizUnit')
    DeptSeq: Number.isFinite(deptSeq) ? deptSeq : 0, // ClosingSeq 62용(현재 미사용이나 안전)
  }];
}

/**
 * ord8 `_SLGWHStockEmpCheck`(@935) 전용 `DataBlock1` — **창고담당자 통제**의 입력.
 *
 * **통제의 실체**(SP 전문 실측): `IsWHEmp='1'`(담당자 지정 필수) 창고에 대해 로그인 사용자가
 * `_TDAWHEmp` 등록 담당자가 아니면 차단한다. 실제 인가 주체는 블록의 `EmpSeq`가 아니라
 * `@UserSeq`→`@LoginEmpSeq`(`_FCACompanyMultiUser`)이고, 블록 `EmpSeq`는 `A.EmpSeq <> 0`
 * **활성화 게이트**일 뿐이다 — 그래서 비0이기만 하면 족하다.
 *
 * ⛔ **전용 봉투가 아니면 통제가 조용히 무장해제된다**: `WHSeq`는 **라인 블록(2328/DataBlock2)에만**
 * 있고 **헤더(2328/DataBlock1, 101열)엔 없다**(§1.1/§1.2 실측). 공유 헤더봉투를 넘기면 `WHSeq`=NULL →
 * `WHERE WHSeq <> 0`이 **UNKNOWN** → `IF EXISTS` 거짓 → `UPDATE` 0회 → **Status=0 유지 → 에러 없이
 * 통과**(ord2 `_SCOMCloseCheck`와 동일한 「조용한 통과」 클래스). 935/DataBlock1은 **7열**이라
 * 헤더 필드(`CustSeq`/`InvoiceDate`…)를 실으면 `_SCAOpenXmlToTemp`가 조용히 버린다.
 * (통제는 **살아있다** — `.206` 실측 `_TDAWH` 425개 중 `IsWHEmp='1'` **5개**, `_TDAWHEmp` **2,590행**.
 *  좁지만 실통제 → 「휴면」을 근거로 생략하면 영구 무장해제다, §11 교훈.)
 *
 * **행 구성 = distinct `WHSeq`**: SP의 `IF EXISTS` 게이트와 `UPDATE … JOIN`이 전부 집합 기반이라
 * 라인별 중복행과 결과가 **동일**하다 → 중복 제거가 봉투를 작게 유지한다(택일 근거).
 * **`EmpSeq` 출처**: 라인(2328/DB2)·헤더(2328/DB1) **양쪽에 존재** → 라인의 비0 값을 우선하고
 * 없으면 헤더 `EmpSeq`로 폴백한다(라인이 창고의 실제 귀속처라 더 구체적). 위에 적었듯 SP가 인가에
 * 쓰는 값이 아니므로 비0 여부만 의미가 있다.
 * `WHSeq`≤0 라인은 **skip**(SP 게이트 `A.WHSeq <> 0`과 동일 의미). 결과 0행이면 호출자가 ord8을
 * 건너뛴다 — **행 0 = 창고 지정 라인 0 = 통제 대상 없음**이지 우회가 아니다.
 * itemRows를 오염시키지 않도록 **fresh 객체**로 만든다.
 * @param {object[]} itemRows - 라인들(WHSeq/EmpSeq 소지 가능)
 * @param {object} header - 웹 전송 헤더(EmpSeq 폴백 원천)
 * @returns {object[]} DataBlock1 행(WorkingTag='A', distinct WHSeq)
 */
export function buildInvoiceWHEmpCheckRows(itemRows, header) {
  const headerEmpSeq = Number(header?.EmpSeq);
  const fallbackEmp = Number.isFinite(headerEmpSeq) ? headerEmpSeq : 0;
  const out = [];
  const seen = new Set();
  for (const it of itemRows ?? []) {
    const whSeq = Number(it?.WHSeq);
    if (!Number.isInteger(whSeq) || whSeq <= 0) continue; // 창고 미지정 라인 = 통제 대상 아님
    if (seen.has(whSeq)) continue; // distinct — SP 결과 동일
    seen.add(whSeq);
    // _TSLInvoiceItem.EmpSeq 컬럼 부재(.206 실측) → 라인 폴백은 사실상 미발화, 활성값은 헤더 EmpSeq(write.ts가 >0 강제)
    const lineEmp = Number(it?.EmpSeq);
    out.push({
      WorkingTag: 'A',
      WHSeq: whSeq,
      EmpSeq: Number.isFinite(lineEmp) && lineEmp !== 0 ? lineEmp : fallbackEmp,
    });
  }
  return out;
}

/**
 * ord17 `_SCOMSourceDailySave`(@3181) 전용 `DataBlock1` 링크행 — 라인 1건당 `_TCOMSourceDaily` 1행.
 * 구매요청 `buildSourceDailyRows`와 동형이나 **To 계열이 다르다**: `ToTableSeq=18`(`_TSLInvoiceItem`),
 * `ToSeq`=채번 InvoiceSeq, `ToSerl`=라인 InvoiceSerl(§11.6 — 메타+실데이터 2중 확증).
 *
 * `FromSeq`(=`BomOrderSeq`)가 양의 정수가 아닌 라인은 **skip**(sourceless graceful — 데스크톱
 * A-INSERT 게이트 `FromSeq>0`과 동일). 링크행을 원 itemRows에 얹지 않고 **fresh 객체**로 만들어
 * ord13 `_SSLInvoiceItemSave`가 소비하는 DataBlock2에 From/To 링크필드가 새지 않게 격리한다.
 * 수량 키 `STDQty`는 **2328 DataBlock2 원문 케이싱**(§1.2 — 대문자 확정, 구매요청식 D1 역전 없음).
 * `FromAmt`/`FromVAT`/`PrevFromTableSeq`는 상수 0(구매요청 선례 — 정확 금액/다단계 PrevFrom은 범위 밖).
 * @param {object[]} itemRows - 채번(InvoiceSeq)·Serl 브리지가 끝난 라인들
 * @param {number} invoiceSeq - 채번된 거래명세서 코드(ToSeq)
 * @param {{sourceLinks?: Array<{fromTableSeq:number, fromSeq:number, fromSerl:number, qty:number}>}} [opts]
 *   [sl-parts-auto Phase2 Task3] `opts.sourceLinks` 지정 시 원천(From*)을 itemRows의 BomOrderSeq/Serl
 *   대신 이 배열에서 취한다(같은 인덱스로 itemRows와 1:1 대응 — `queryInvoiceDraft`가 items와 나란히
 *   생성하는 병렬 배열, sl-parts-auto 수주 원천 §fromTableSeq=19 대상). **미지정 시 이 함수는 기존 동작과
 *   100% 동일**(아래 원본 루프 그대로) — 후방호환이 이 옵션의 유일한 존재 이유다. `sourceLinks` 지정 시
 *   길이 불일치·필드 정수/유한수 위반은 **throw**한다(`buildInvoiceSourceDailyRowsFromLinks` 하드닝 —
 *   조용히 라인이 뒤바뀌는 것보다 시끄러운 실패를 택한다).
 * @returns {object[]} DataBlock1 링크행(WorkingTag='A')
 */
export function buildInvoiceSourceDailyRows(itemRows, invoiceSeq, opts) {
  const sourceLinks = opts?.sourceLinks;
  if (sourceLinks) {
    return buildInvoiceSourceDailyRowsFromLinks(itemRows, invoiceSeq, sourceLinks);
  }
  const out = [];
  for (const it of itemRows ?? []) {
    const fromSeq = Number(it.BomOrderSeq);
    if (!Number.isInteger(fromSeq) || fromSeq <= 0) continue; // sourceless 라인 skip
    const qty = it.Qty ?? 0;
    const stdQty = it.STDQty ?? 0;
    out.push({
      WorkingTag: 'A',
      FromTableSeq: FROM_TABLE_SEQ_BOMORDER, // 2000006 = evdm_TPDSpecBomOrderBuyReq
      FromSeq: fromSeq,
      FromSerl: Number(it.BomOrderSerl) || 0,
      FromSubSerl: 0,
      ToTableSeq: TO_TABLE_SEQ_INVOICEITEM, // 18 = _TSLInvoiceItem
      ToSeq: invoiceSeq,
      ToSerl: it.InvoiceSerl,
      ToSubSerl: 0,
      FromQty: qty,
      FromSTDQty: stdQty,
      FromAmt: 0,
      FromVAT: 0,
      ToQty: qty,
      ToSTDQty: stdQty,
      PrevFromTableSeq: 0,
    });
  }
  return out;
}

/**
 * [sl-parts-auto Phase2 Task3] `buildInvoiceSourceDailyRows`의 opts.sourceLinks 경로 — 원 함수와
 * 동형 봉투(필드 구성·상수 0 규칙 동일)를 만들되 From*(FromTableSeq/FromSeq/FromSerl/qty)를 itemRows의
 * BomOrderSeq/BomOrderSerl 대신 `sourceLinks[i]`(itemRows와 같은 인덱스)에서 취한다. To*는 원 함수와
 * 동일하게 itemRows에서(ToSerl=InvoiceSerl) 취한다. fromSeq가 양의 정수가 아닌 링크는 skip(원 함수의
 * sourceless-skip과 동일 판정).
 *
 * ⛔ [리뷰 하드닝 — Important] **길이 불일치 fail-loud**: `sourceLinks`가 `itemRows`와 인덱스 1:1
 * 대응한다는 것은 암묵 계약이다. 어긋나면(예: 배열이 밀리거나 일부만 전달) 진행연결이 라인별로
 * 조용히 뒤바뀌거나 누락될 수 있다 — 조용히 틀리느니 시끄럽게 실패한다. `sourceLinks.length !==
 * itemRows.length`면 즉시 throw(→ 바깥 tx catch가 rollback). `sourceLinks=[]`에 `itemRows`가
 * 비어있지 않으면 이 가드가 자동으로 걸려 throw된다 — **의도된 동작**: 우리 파이프라인은 모든
 * 명세서 라인이 수주 라인 원천이라 링크가 항상 있어야 하고, 빈 링크는 버그다.
 * ⛔ [리뷰 하드닝 — Minor] **정수/유한수 검증**: 원 함수는 itemRows 내부 상수(BomOrderSeq 등)만 다뤄
 * NaN 위험이 없었지만, 이 경로는 외부(sl-parts-auto 수주 원천) 입력을 받으므로 `FromTableSeq: NaN`
 * 같은 값이 그대로 XML로 흘러갈 수 있다. `fromTableSeq`/`fromSeq`/`fromSerl`이 정수가 아니면(또는
 * NaN/undefined) throw, `qty`가 유한수가 아니면 throw. 검증 순서 = **타입(정수/유한수) 먼저 throw,
 * 그 다음** `fromSeq<=0`이면 기존과 동일하게 skip(sourceless graceful — throw 아님).
 * @param {object[]} itemRows
 * @param {number} invoiceSeq
 * @param {Array<{fromTableSeq:number, fromSeq:number, fromSerl:number, qty:number}>} sourceLinks
 * @returns {object[]} DataBlock1 링크행(WorkingTag='A')
 */
function buildInvoiceSourceDailyRowsFromLinks(itemRows, invoiceSeq, sourceLinks) {
  const rows = itemRows ?? [];
  if (sourceLinks.length !== rows.length) {
    throw new Error(
      `sl-parts-auto sourceLinks/itemRows 길이 불일치: links=${sourceLinks.length} items=${rows.length}`
      + ' — 인덱스 1:1 대응 위반',
    );
  }
  const out = [];
  for (let i = 0; i < rows.length; i += 1) {
    const it = rows[i];
    const link = sourceLinks[i];
    const fromTableSeq = Number(link?.fromTableSeq);
    if (!Number.isInteger(fromTableSeq)) {
      throw new Error(`sl-parts-auto sourceLinks[${i}].fromTableSeq가 정수가 아님: ${JSON.stringify(link?.fromTableSeq)}`);
    }
    const fromSeq = Number(link?.fromSeq);
    if (!Number.isInteger(fromSeq)) {
      throw new Error(`sl-parts-auto sourceLinks[${i}].fromSeq가 정수가 아님: ${JSON.stringify(link?.fromSeq)}`);
    }
    const fromSerl = Number(link?.fromSerl);
    if (!Number.isInteger(fromSerl)) {
      throw new Error(`sl-parts-auto sourceLinks[${i}].fromSerl이 정수가 아님: ${JSON.stringify(link?.fromSerl)}`);
    }
    const qty = Number(link?.qty);
    if (!Number.isFinite(qty)) {
      throw new Error(`sl-parts-auto sourceLinks[${i}].qty가 유한수가 아님: ${JSON.stringify(link?.qty)}`);
    }
    if (fromSeq <= 0) continue; // sourceless 라인 skip(원 함수와 동일 판정 — 타입 검증 통과 후에만)
    const stdQty = it.STDQty ?? 0;
    out.push({
      WorkingTag: 'A',
      FromTableSeq: fromTableSeq,
      FromSeq: fromSeq,
      FromSerl: fromSerl,
      FromSubSerl: 0,
      ToTableSeq: TO_TABLE_SEQ_INVOICEITEM, // 18 = _TSLInvoiceItem
      ToSeq: invoiceSeq,
      ToSerl: it.InvoiceSerl,
      ToSubSerl: 0,
      FromQty: qty,
      FromSTDQty: stdQty,
      FromAmt: 0,
      FromVAT: 0,
      ToQty: qty,
      ToSTDQty: stdQty,
      PrevFromTableSeq: 0,
    });
  }
  return out;
}

/**
 * ord15 `_SCOMConfirmCreate`(@2609) 전용 `DataBlock1` 확정행 — 명세서 1건당 `_TSLInvoice_Confirm` 1행.
 *
 * **`CfmSeq` = 채번된 InvoiceSeq**가 핵심. 공유 헤더봉투를 그대로 넘기면 헤더엔 `InvoiceSeq`만 있고
 * `CfmSeq` 원소가 없어 2609 스키마가 NULL→0으로 정규화 → **`CfmSeq=0` 고아 확정행**이 조용히 생긴다.
 * 실데이터 `_TSLInvoice_Confirm` 176,630행은 **`CfmSeq=0`이 0건**이고 범위가 `InvoiceSeq`와 일치
 * (1~346,930) → 고아 생성은 데스크톱 대비 명백한 오염이다(§11.6).
 * ★ **`TableName='_TSLInvoice'` 동반 필수** — 데스크톱 Lua 주석 「확정 때문에 추가」가 지목하는 행선지가
 * ord2(2639)가 아니라 **여기(2609)** 다(§11.5). 비면 `<TableName>_Confirm` 동적 테이블명이 `_Confirm`이
 * 되어 확정행이 조용히 누락된다.
 * 나머지 확정필드(CfmSecuSeq/IsAuto/CfmCode/CfmDate…)는 `_SCOMConfirmCreateSub`가 채운다 — 웹은 키만 넘긴다.
 *
 * invoiceSeq가 양의 정수가 아니면 **빈 배열** → ord15는 0행 입력으로 무동작(고아 생성 대신 안전 no-op).
 * @param {number} invoiceSeq - 채번된 거래명세서 코드(= CfmSeq)
 * @returns {object[]} DataBlock1 확정행(0 또는 1행, WorkingTag='A')
 */
export function buildInvoiceConfirmCreateRows(invoiceSeq) {
  const seq = Number(invoiceSeq);
  if (!Number.isInteger(seq) || seq <= 0) return [];
  return [{
    WorkingTag: 'A',
    TableName: INVOICE_CONFIRM_TABLE_NAME,
    CfmSeq: seq,
    CfmSerl: 0,
    CfmSubSerl: 0,
  }];
}

/**
 * 2002821 거래명세서 생성 체인 실행기 — svc 2327 m2 K-WF(§11.1) 전용 재현. `execPoReqCreateChain`과
 * 동형(다중블록 봉투 + 채번 브리지 + 단일 tx)이나 **이 화면 고유의 4개 계약**을 담는다:
 *   (1) **per-step @ServiceSeq 8종**(INVOICE_STEP_SERVICE_SEQ, 기본 2328) — flat 금지.
 *   (2) **ord2 전용 봉투**(@2639 bare 이름) — 마감 통제. 조용한 통과 차단.
 *   (3) **채번 브리지 2종**: `_SSLInvoiceCheck` echo `InvoiceSeq`(**`+1` 보정 실재 → 자체 채번 금지**)/
 *       `InvoiceNo` → 헤더+전 라인 스탬프. `_SSLInvoiceItemCheck` echo `InvoiceSerl`을 **`IDX_NO` 키
 *       매칭**으로 라인 스탬프 — SP 채번식이 `@MaxInvoiceSerl + IDX_NO`라 `IDX_NO`가 정합 키다
 *       (구매요청은 `@Seq + DataSeq`였다 — **선례 오이식 금지**, §11.6).
 *   (4) **ord17 BLANK 가드**: 링크행 0건이면 ord17을 **아예 호출하지 않는다**(데스크톱 ord16 Lua
 *       `if …FromTableSeq=='' or =='0' then GotoIndex('BLANK')` 등가).
 * 단일 tx. 어느 스텝이든 Status≠0 → 롤백 + `{ok:false, rows}`.
 * 빈 recordset 정책: Check 2종은 채번 무결성 가드로 echo 필수(없으면 throw+롤백). 부수 SP는 빈 허용
 *   (`_SCOMGetCloseTypeQuery`는 이 화면에서 실제로 0행이 정상 — §11.5). Status≠0만 롤백.
 * `WorkingTag='A'` 서버강제(호출자 태그 무시 — 생성 전용). 스칼라 @WorkingTag=''(per-row 게이트;
 *   ⚠ `_SSLInvoiceItemSave`는 스칼라 `'AUTO'`를 받으면 OPENXML/에코를 생략하는 SubSP 모드로 빠진다 — §3.2).
 * @param {object} pool - mssql ConnectionPool
 * @param {{header:object, items:object[]}} payload - 헤더 1건 + 라인 N건
 * @param {number} userSeq - 로그인 사용자 (LastUserSeq 서버주입, 클라 전송 무시)
 * @param {{sourceLinks?: Array<{fromTableSeq:number, fromSeq:number, fromSerl:number, qty:number}>}} [opts]
 *   [sl-parts-auto Phase2 Task3] `opts.sourceLinks` → ord16 진행연결 봉투(`buildInvoiceSourceDailyRows`)를
 *   이 링크로 구성한다(§fromTableSeq=19 수주 원천 등). **미지정 시 체인 전체가 기존 BOM오더(2000006)
 *   동작과 100% 동일** — 나머지 12스텝은 opts와 무관하게 손대지 않는다.
 * @returns {Promise<{ok:true, rows:object[], invoiceSeq:number, invoiceNo:string}|{ok:false, rows:object[]}>}
 */
export async function execInvoiceCreateChain(pool, payload, userSeq, opts) {
  if (!isInvoiceWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (INVOICE_WRITE_ENABLED).');
  }
  const { header, items } = payload ?? {};
  // WorkingTag='A' 서버강제(spread 뒤 배치 — 호출자 D/U 무시). 헤더 TableName 표식은 없다:
  // 이 화면의 TableName 행선지는 ord15(2609) 확정행이지 공유 헤더봉투가 아니다(§11.5).
  let headerRows = [{ ...header, WorkingTag: 'A' }];
  // ★ `IDX_NO`/`InvoiceSerl`도 spread 뒤 서버강제(호출자 값 무시) — 둘 다 채번 계약의 원천이다:
  //  · `IDX_NO`: 점프SP `evdm_SPDPBOMInvoiceItemJumpQuery`가 `SELECT PBOM.IDX_NO`로 **실제 방출**하므로
  //    (§6.1 #1) 점프 grid 행을 그대로 넘기면 호출자 값이 블록 채번을 덮는다. 전량선택(1..N 연속)은
  //    우연히 맞지만 **부분선택**(예 {3,7})이면 SP는 `@Max+IDX_NO`로 채번하는데 아래 Serl 브리지는
  //    블록 순번(1,2)으로 조회 → 매칭 실패 → throw → **저장 불가**. 봉투 채번과 브리지 키를 일치시킨다.
  //  · `InvoiceSerl`: `_SSLInvoiceItemCheck`는 **`InvoiceSerl = 0 OR IS NULL`인 행만** 채번한다.
  //    호출자가 값을 실으면 SP가 채번을 건너뛰고 그 값을 에코 → 브리지는 양의정수라 통과 →
  //    **클라이언트가 Serl을 좌우**한다. 실행기가 `.206` 직전 마지막 방어선이므로 여기서 0으로 리셋.
  let itemRows = (items ?? []).map((it, i) => ({
    ...it, WorkingTag: 'A', IDX_NO: i + 1, InvoiceSerl: 0,
  }));
  let invoiceSeq = null;
  let invoiceNo = null;

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const sp of INVOICE_CREATE_STEPS) {
      if (!INVOICE_WRITE_SP_WHITELIST.has(sp)) {
        throw new Error(`SP not in write whitelist: ${sp}`);
      }
      const stepServiceSeq = INVOICE_STEP_SERVICE_SEQ[sp] ?? INVOICE_DEFAULT_SERVICE_SEQ;

      // 봉투 특수화 — 3개 스텝은 공유 봉투가 아니라 전용 DataBlock1을 받는다.
      // (ord11 `_SCOMConfirmDelete`는 공유 봉투 그대로 + @2609만 교정 — K-WF ParametersType=146001
      //  = 원본 inputData. 2609 스키마는 /ROOT/DataBlock1만 읽고 DataBlock2는 무시하며, CfmSeq 원소
      //  부재→0 → 고아 스윕 `DELETE … WHERE CfmSeq=0`이 무동작. 구매요청 ord2와 동일 판정.)
      let xml;
      if (sp === '_SCOMCloseCheck') {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: buildInvoiceCloseCheckRows(headerRows[0]) });
      } else if (sp === '_SLGWHStockEmpCheck') {
        // ord8 창고담당자 통제 — `WHSeq`가 헤더 스키마(2328/DB1)에 없어 공유봉투로는 조용히 통과한다.
        const whRows = buildInvoiceWHEmpCheckRows(itemRows, headerRows[0]);
        if (whRows.length === 0) {
          // 유효 WHSeq 라인 0 = 창고 지정 라인 0 = **통제 대상 없음**(SP 게이트 `A.WHSeq<>0`과 동일
          // 판정) → 호출해도 무동작. 통제 우회가 아니라 대상 부재다(ord15/16 BLANK 가드와 동형).
          console.log('[sl-invoice-write] create/_SLGWHStockEmpCheck skipped (유효 WHSeq 라인 0 — 통제 대상 없음)');
          continue;
        }
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: whRows });
      } else if (sp === '_SCOMConfirmCreate') {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: buildInvoiceConfirmCreateRows(invoiceSeq) });
      } else if (sp === '_SCOMSourceDailySave') {
        const linkRows = buildInvoiceSourceDailyRows(itemRows, invoiceSeq, opts);
        if (linkRows.length === 0) {
          // ord16 Lua BLANK 가드 재현 — 링크행이 없으면 데스크톱은 ord17을 건너뛴다(GotoIndex('BLANK')).
          console.log('[sl-invoice-write] create/_SCOMSourceDailySave skipped (링크행 0 — BLANK 가드)');
          continue;
        }
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: linkRows });
      } else {
        xml = buildMultiBlockWriteEnvelope({ DataBlock1: headerRows, DataBlock2: itemRows });
      }

      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, stepServiceSeq);
      req.input('WorkingTag', sql.NVarChar(10), ''); // per-row 게이트 — 'AUTO' 금지(§3.2)
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, INVOICE_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(sp);
      const records = result.recordset ?? [];
      console.log(`[sl-invoice-write] create/${sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[sl-invoice-write] create/${sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }

      // ── ord5 채번 브리지: `_SSLInvoiceCheck`가 `_SCOMCreateNo`/`_SCOMCreateSeq`로 채번 후
      //    `SET InvoiceSeq=@InvoiceSeq + 1` 하고 `SELECT * FROM #TSLInvoice` 전열 에코(§11.6).
      //    **`+1` 보정이 실재하므로 웹 자체 채번은 금지** — 에코값만 신뢰한다. 라인 InvoiceSeq는
      //    다음 ItemCheck의 `MAX(InvoiceSerl) … ON A.InvoiceSeq=B.InvoiceSeq` 조인키라 필수.
      if (sp === '_SSLInvoiceCheck') {
        const echo = recordsToRows(records);
        const seq = Number(echo[0]?.InvoiceSeq);
        if (!Number.isInteger(seq) || seq <= 0) {
          throw new Error(
            `거래명세서 채번 실패: _SSLInvoiceCheck echo의 InvoiceSeq가 양의 정수가 아님(${JSON.stringify(echo[0]?.InvoiceSeq)}) — 롤백`,
          );
        }
        const no = echo[0]?.InvoiceNo;
        if (no === null || no === undefined || String(no) === '') {
          throw new Error('거래명세서 채번 실패: _SSLInvoiceCheck echo에 InvoiceNo 없음 (롤백)');
        }
        invoiceSeq = seq;
        invoiceNo = no;
        headerRows = headerRows.map((h) => ({ ...h, InvoiceSeq: invoiceSeq, InvoiceNo: invoiceNo }));
        itemRows = itemRows.map((it) => ({ ...it, InvoiceSeq: invoiceSeq }));
      // ── ord7 Serl 브리지: `_SSLInvoiceItemCheck`가 `SET InvoiceSerl = @MaxInvoiceSerl + IDX_NO`
      //    후 `SELECT * FROM #TSLInvoiceItem` 에코(§11.6). **키는 `IDX_NO`** — 채번식이 그것에
      //    의존한다(`DataSeq`는 2328 DataBlock2 106열에 아예 없다). itemRows[i]는 위 서버강제로
      //    `IDX_NO=i+1`을 **명시 소지**하므로(호출자 값 무시 — `_serializeRow` 기본값에 기대지 않는다.
      //    기본값은 행이 키를 가지면 덮이므로 강제의 근거가 못 된다), 배열 위치(echo[i])가 아니라
      //    그 IDX_NO 값으로 대응시킨다
      //    — echo 순서 가정을 제거해 잘못된 순번이 조용히 저장되는 사고를 차단. 불일치는 전부
      //    throw(→바깥 catch에서 rollback).
      } else if (sp === '_SSLInvoiceItemCheck') {
        const echo = recordsToRows(records);
        if (itemRows.length !== echo.length) {
          throw new Error(
            `쓰기 체인 이상: _SSLInvoiceItemCheck echo 매칭 실패(행수) — 입력 ${itemRows.length}행 / echo ${echo.length}행 (롤백)`,
          );
        }
        const echoByIdxNo = new Map(echo.map((e) => [Number(e.IDX_NO), e]));
        itemRows = itemRows.map((it, i) => {
          const lineIdxNo = i + 1; // _serializeRow의 블록 내 IDX_NO 채번(1-based)과 동일
          const matched = echoByIdxNo.get(lineIdxNo);
          if (!matched) {
            throw new Error(`쓰기 체인 이상: _SSLInvoiceItemCheck echo 매칭 실패(IDX_NO=${lineIdxNo} 없음) — 롤백`);
          }
          const serl = Number(matched.InvoiceSerl);
          if (!Number.isInteger(serl) || serl <= 0) {
            throw new Error(
              `쓰기 체인 이상: _SSLInvoiceItemCheck echo 매칭 실패(IDX_NO=${lineIdxNo} InvoiceSerl 값 이상: ${matched.InvoiceSerl}) — 롤백`,
            );
          }
          return { ...it, InvoiceSerl: serl };
        });
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows, invoiceSeq, invoiceNo };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

// ===========================================================================
// SCM 외주구매실적등록(2002609) 저장(m2)/Cut(m5) 체인 — docs/scm-web/probes/wr_save_contract.md 실측.
// 이 태스크(SCM WR2 Task 2)는 `_runChain`(공통 코어, MRP/BUYREQ가 공유) 재사용 + 체인 메타데이터만
// 정의한다 — POREQ/INVOICE처럼 채번 브리지(WorkReportSeq 등)를 직접 구현하는 전용 실행기가 아니다
// (브리지 배선은 후속 태스크 범위, 브리프 명시). 게이트: SCM_WR_WRITE_ENABLED === 'true'일 때만(기본 OFF).
//
// 범위: SAVE-PRIMARY(svc2000447.m1, §2-A 10 SP-CALL 스텝)와 CUT-WR(svc2894.m2, §2-C 12 SP-CALL 스텝)만
//   정의한다. SAVE-SUB/CUT-SUB(svc2894.m7, 공구/작업자/비가동 서브그리드, §2-B)는 서브1 UI에 해당 입력이
//   없어 이번 범위 밖(브리프 지시) — 조건부(DataBlock3/4 rows>0) 배선은 후속 태스크에서 추가한다.
//
// ⚠ K-WF 스텝별 @ServiceSeq 상이(ref_kwf_per_step_serviceseq) — 두 체인 전 스텝이 각자의
//   ProcessServiceSeq(§2-A/§2-C 표)를 명시한다. flat 바인딩 금지(다른 화면과 동일 함정, §2-C 원문 "부속 SP가
//   남의 스키마로 해석").
//
// input 정책: 1스텝만 'original', 이후 전 스텝은 'previous' — Check가 채번한 값(WorkReportSeq 등)이 echo를
//   통해 이후 스텝들로 전파돼야 계약이 성립한다(§4 "화면 Lua가 이를 회수해 이후 스텝에 전파"). MRP/BUYREQ의
//   2단 Check→Save(previous) 관례를 N스텝 체인으로 그대로 확장한 것 — 새 프로토콜 아님.
//
// scalarWorkingTag: §7 판정 — `_SCOMSourceDailySave`/`_SLGInOutDailyBatch` 2개 SP만 스칼라 `@WorkingTag='D'`를
//   행별 값과 AND로 요구하는 삭제 전용 분기가 있다(그 외 SP는 행별 WorkingTag만으로 A/U/D를 판별). save
//   체인(신규/수정)은 스칼라가 'D'면 안 되므로 러너 기본값('')을 쓰고, cut 체인(삭제)은 §7 권고("전 SP에
//   스칼라도 행 대표값과 동일하게 채워 보내는 편이 안전")에 따라 전 스텝에 'D'를 일관 전송한다.
// ===========================================================================

export const WR_PGM_SEQ = 2002609;

// 통제 1건(.206) PASS 후에만 리뷰 커밋으로 true로 뒤집는다 — env만으로는 개방 불가(코덱스 감사 반영).
// 잔존 확인: wr_control_plan.md §5.2 (현재: WorkHour/ProcHour/SerialNoFrom 폼+_wrHeaderFields 배선
// 완료 — Task 6b, 통제 1건(.206) 실행만 남음)
export const WR_CONTROL_VERIFIED = false; // 통제 1건 중단 상태(2026-07-24) — 저장체인은 완주했으나
// 생산입고 수불(InOutDaily) 미생성 갭 규명 중 + 원복 미수행. 재개 절차·잔존물은 wr_control_plan.md 실행결과 참조.

/** env 게이트 — 미설정/그 외 값(대소문자 무관 'TRUE' 포함) 전부 차단, 정확히 'true'만 허용(기본 OFF).
 *  Task 6(코덱스 감사 반영) — WR_CONTROL_VERIFIED가 false인 한 env가 'true'여도 항상 false(env 단일
 *  결정 위험 차단). WR_CONTROL_VERIFIED는 통제 1건(.206) PASS 후 리뷰 커밋으로만 true로 뒤집는다. */
// Task 5(wr_field_sourcing.md)로 2909 헤더 20 NOT NULL 필드 중 17개 + InOutDailyBatch BizUnit,
// Task 6b로 잔존 3필드(WorkHour/ProcHour/SerialNoFrom, _wrHeaderFields까지)를 모두 해소했다 —
// 필드 소싱/배선 관점에서는 개방 가능하나, wr_control_plan.md §5.2가 요구하는 통제 1건(.206
// 실제 저장 검증)이 아직 미실행이라 WR_CONTROL_VERIFIED는 여전히 false로 유지한다.
export function isWrWriteEnabled() {
  return WR_CONTROL_VERIFIED && String(process.env.SCM_WR_WRITE_ENABLED || '') === 'true';
}

/**
 * 쓰기 체인 정의 — §2-A(SAVE-PRIMARY)/§2-C(CUT-WR) 표를 {sp, input, serviceSeq} 리터럴로 그대로 전개.
 *
 * ⚠ 두 체인 모두 `_SLGLotNoMasterCheck`/`_SLGLotNoMasterSave`가 **2회 반복**된다(Lot 1회차/2회차,
 *   §2-A ord6·7과 ord10·11 / §2-C ord8·9와 ord12·13) — 원장 표 그대로이며 중복 제거하지 않는다.
 * ⚠ cut의 `_SPDSFCWorkReportMatOutSave`(§2-C ord15)는 실제로는 `GetServiceEnv(6201)` true일 때만
 *   실행되는 **조건부** 스텝이다(ord14 Lua 분기). 이 리터럴은 원장 §2 표를 그대로 전개한 것이라
 *   무조건 포함돼 있다 — 조건부 스킵은 실행기(브리지 배선 태스크) 몫이며 이번 태스크 범위 밖이다
 *   (concerns 보고 대상).
 */
export const WR_WRITE_CHAINS = {
  save: [
    { sp: '_SCOMCloseItemCheck', input: 'original', serviceSeq: 2639, block: 'DataBlock2' }, // ord3 마감 통제
    { sp: '_SPDSFCWorkReportCheck', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord4 실적 검증 + WorkReportSeq 채번(§4)
    { sp: '_SLGLotNoMasterCheck', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord6 Lot 검증(1회차)
    { sp: '_SLGLotNoMasterSave', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord7 Lot 저장(1회차)
    { sp: '_SPDSFCWorkReportSave', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord8 실적 헤더 저장(_TPDSFCWorkReport)
    { sp: '_SLGLotNoMasterCheck', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord10 Lot 검증(2회차)
    { sp: '_SLGLotNoMasterSave', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord11 Lot 저장(2회차)
    { sp: '_SPDSFCWorkReportMatOutSave', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord13 자재 출고(무조건 강제, §2-A 각주 "사내외주 무조건 자동처리요청")
    { sp: '_SCOMSourceDailySave', input: 'previous', serviceSeq: 3181, block: 'DataBlock1' }, // ord14 진행연결(_TComSourceDaily)
    { sp: '_SLGInOutDailyBatch', input: 'previous', serviceSeq: 2619, block: 'DataBlock1' }, // ord16 생산입고 반영
  ],
  cut: [
    { sp: '_SCOMGetCloseTypeQuery', input: 'original', serviceSeq: 4960, block: 'DataBlock1' }, // ord1 마감유형 조회(SAVE-PRIMARY엔 없음)
    { sp: '_SCOMCloseCheck', input: 'previous', serviceSeq: 2639, block: 'DataBlock1' }, // ord3 마감 통제(SAVE-PRIMARY엔 없음)
    { sp: '_SCOMCloseItemCheck', input: 'previous', serviceSeq: 2639, block: 'DataBlock2' }, // ord5 (SAVE-PRIMARY ord3과 동일 SP)
    { sp: '_SPDSFCWorkReportCheck', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord6 (SAVE-PRIMARY ord4와 동일 SP)
    { sp: '_SLGLotNoMasterCheck', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord8 Lot 검증(1회차)
    { sp: '_SLGLotNoMasterSave', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord9 Lot 저장(1회차)
    { sp: '_SPDSFCWorkReportSave', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord10 (SAVE-PRIMARY ord8과 동일 SP — WorkingTag='D' 분기로 삭제)
    { sp: '_SLGLotNoMasterCheck', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord12 Lot 검증(2회차)
    { sp: '_SLGLotNoMasterSave', input: 'previous', serviceSeq: 4422, block: 'DataBlock1' }, // ord13 Lot 저장(2회차)
    { sp: '_SPDSFCWorkReportMatOutSave', input: 'previous', serviceSeq: 2909, block: 'DataBlock1' }, // ord15 — ⚠조건부(env 6201), 상단 주석 참조
    { sp: '_SCOMSourceDailySave', input: 'previous', serviceSeq: 3181, block: 'DataBlock1' }, // ord16 — 스칼라 @WorkingTag='D' 필요(§7 예외3)
    { sp: '_SLGInOutDailyBatch', input: 'previous', serviceSeq: 2619, block: 'DataBlock1' }, // ord18 — 스칼라 @WorkingTag='D' 필요(§7 예외4)
  ],
};

/** WR 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 10종 — save 8종 + cut 전용 2종) */
export const WR_WRITE_SP_WHITELIST = new Set(Object.values(WR_WRITE_CHAINS).flat().map((s) => s.sp));

/** K-WF 진입점 ServiceSeq(§0 요약표: SAVE-PRIMARY=2000447, CUT-WR=2894) — 두 체인 전 스텝이
 *  자신의 ProcessServiceSeq를 명시하므로(위 리터럴) `_runChain`의 cfg.serviceSeq 폴백은 오늘
 *  기준 실제로 발화하지 않는다. 그래도 안전한 기본값을 남겨 향후 스텝 추가 시 무표식 SP가
 *  임의값(undefined→NaN)으로 흐르지 않게 한다. */
const WR_CHAIN_ENTRY_SERVICE_SEQ = { save: 2000447, cut: 2894 };

/** 체인별 스칼라 @WorkingTag — 상단 "scalarWorkingTag" 절 판정(§7) 그대로. */
const WR_CHAIN_SCALAR_WORKING_TAG = { save: '', cut: 'D' };

/** 진행연결(`_SCOMSourceDailySave`, 3181.DataBlock1) From/ToTableSeq 상수 — Task 4 probe1(.206 실측,
 *  2026-07-23) 확정. `_TComProgTable`(ProgTableSeq 5=`_TPDSFCWorkOrder`/6=`_TPDSFCWorkReport`, 각
 *  ProgTableSeqColumn=WorkOrderSeq/WorkReportSeq, ProgTableSerlColumn=WorkOrderSerl/'') 메타 +
 *  `_TComSourceDaily WHERE PgmSeq=2002609` 실적 56,834행 전량이 {FromTableSeq:5, ToTableSeq:6}
 *  단일값(2중 확증, pu-poreq FROM_TABLE_SEQ_BOMORDER/sl-invoice TO_TABLE_SEQ_INVOICEITEM과 동일
 *  방법론). 이 두 상수가 비면(0) SP가 `_TComSourceDaily` INSERT 자체를 조용히 스킵한다(위 JSDoc). */
const WR_SOURCE_DAILY_FROM_TABLE_SEQ = 5; // _TPDSFCWorkOrder
const WR_SOURCE_DAILY_TO_TABLE_SEQ = 6; // _TPDSFCWorkReport

/**
 * WR 쓰기 체인 실행 — SCM_WR_WRITE_ENABLED 게이트 후 공통 코어(`_runChain`)에 위임.
 * MRP의 `execWriteChain`과 동형(체인이 이미 chainKey→steps 배열이라 execWriteChainCfg의
 * chainsCfg[key].steps 언랩이 필요 없음).
 * @param {object} pool - mssql ConnectionPool
 * @param {'save'|'cut'} chainKey
 * @param {object[]} rows - WorkingTag 포함 실적행(현재 체인은 브리지 미배선 — 호출자가 이미 배선된 행을 공급)
 * @param {number} userSeq
 * @param {object} [opts] - { gateFn?:()=>boolean } — 기본 isWrWriteEnabled(WR_CONTROL_VERIFIED 하드게이트).
 *   `pages/api/scm/work-report/save.js`는 opts 없이 호출해 항상 실게이트를 탄다 — 이 파라미터는
 *   execWriteChainCfg의 기존 gateFn 주입 관례(BUYREQ/POREQ)를 그대로 재사용해, Task 6(WR_CONTROL_VERIFIED
 *   상수화)로 env만으로는 열 수 없게 된 이 체인의 SP 순서/롤백 오케스트레이션 유닛테스트가 여전히
 *   게이트 이후 로직을 검증할 수 있게 한 것 — 프로덕션 경로의 실제 게이트는 변경되지 않는다.
 */
export async function execWrWriteChain(pool, chainKey, rows, userSeq, opts) {
  const gate = opts?.gateFn ?? isWrWriteEnabled;
  if (!gate()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (SCM_WR_WRITE_ENABLED).');
  }
  const chain = WR_WRITE_CHAINS[chainKey];
  if (!chain) throw new Error(`알 수 없는 쓰기 액션: ${chainKey}`);
  return _runChain(
    pool,
    {
      serviceSeq: WR_CHAIN_ENTRY_SERVICE_SEQ[chainKey] ?? 0,
      pgmSeq: WR_PGM_SEQ,
      whitelist: WR_WRITE_SP_WHITELIST,
      logTag: 'scm-wr-write',
      chainKey,
      scalarWorkingTag: WR_CHAIN_SCALAR_WORKING_TAG[chainKey] ?? '',
    },
    chain,
    rows,
    userSeq,
  );
}

// ===========================================================================
// SCM WR2 Task 3b — save 전용 실행기: buildStepEnvelope + execWrSaveChain.
//
// T3 리뷰 확정 사실: `_runChain`(위 execWrWriteChain이 위임하는 공통 코어)은 'previous' 입력 모드에서
// 직전 스텝의 recordset을 그대로 다음 스텝 XML로 echo한다 — 단일 DataBlock 스키마 유지를 전제한 설계다.
// 그러나 WR save 체인은 스텝마다 서로 다른 DataBlock 계약을 쓴다(§3-1): ord3=2639.DataBlock2(19필드),
// ord4/8/13=2909.DataBlock1(115필드), ord6·7·10·11=4422.DataBlock1(85필드), ord14=3181.DataBlock1(22필드),
// ord16=2619.DataBlock1(44필드). echo 전파로는 이 스키마 교차가 반영되지 않는다 — 앞 스텝 응답 필드가
// 뒷 스텝 계약에 없는 이름으로 실리면 `_SCAOpenXmlToTemp`가 조용히 버리고(§3-0), 뒷 스텝이 정작 필요한
// 자기 계약 필드(예: ord6 Lot 체크의 ItemSeq/LotNo)는 애초에 echo에 실려있지 않으므로 못 받는다 —
// "조용한 통과" 또는 "필수값 NULL 실패" 둘 중 하나로 낙하한다(invoice/poreq 체인이 이미 겪은 클래스와 동일).
//
// execInvoiceCreateChain/execPoReqCreateChain과 동형 패턴(전용 실행기 + 스텝별 봉투 특수화)으로 이
// 체인만 별도 실행기를 둔다. `WR_WRITE_CHAINS.save`는 여전히 스텝 순서/serviceSeq의 문서적 정본이며
// (위 §2-A 리터럴, 변경하지 않음) 이 실행기가 그 배열을 그대로 순회한다 — 각 스텝의 `input` 필드값
// ('original'/'previous')은 이 실행기에서는 쓰이지 않는다(매 스텝 fresh 봉투 — buildStepEnvelope).
// ===========================================================================

/** CommonHeader 9필드(wr_save_contract.md §3-1) — buildStepEnvelope는 이 필드들과 별개로, 스텝별
 *  선언 계약 키만 채운다(_serializeRow가 WorkingTag/IDX_NO/DataSeq/Selected/Status/Result/ROW_IDX를
 *  자동 병합하므로 buildStepEnvelope 반환 행에 WorkingTag만 명시하면 나머지는 러너가 채운다). */

/**
 * 2909.DataBlock1(115필드) 공용 헤더 필드 — `_SPDSFCWorkReportCheck`/`Save`/`MatOutSave` 3스텝이
 * 공유한다(wr_save_contract.md §3-2). initialRow는 `workReport.mjs`의 `buildSaveRows()`가 이미
 * 소유검증(ownerRow)+입력검증을 마쳐 만든 단일 저장 행 — 여기서 그 필드 이름을 그대로 옮긴다.
 * WorkReportSeq는 포함하지 않는다(스텝별로 다르게 처리 — Check는 미기재, Save/MatOutSave는 호출부가 추가).
 * AssyItemSeq/ProdUnitSeq/ProcRev는 리뷰 Important #1로 추가 — GoodItemSeq/ProcSeq와 동일 근거
 * (osp_orders_equiv.md §2 실출력 82컬럼에 실존, buildSaveRows가 이미 ownerRow에서 채워 넘김).
 *
 * Task 5(wr_field_sourcing.md §1) — wr_control_plan.md §5.2 probe3 BLOCKED-major(2909 헤더 NOT NULL
 * 20필드 중 19/20 미충전, `sys.columns` 재검 시 실제로는 20필드) 중 17필드를 해소해 추가한다.
 * `.206` 미성 실적(`_TPDSFCWorkReport WHERE LastUserSeq=332`, 22,144행)을 (CompanySeq,WorkOrderSeq,
 * WorkOrderSerl) 정확 조인으로 `_TPDSFCWorkOrder`(ownerRow 원천 테이블)와 대조해 확정한 값이다 —
 * buildSaveRows가 이미 이 소스에서 채워 initialRow에 실어 넘기므로 여기서는 그대로 옮기기만 한다.
 *
 * Task 6b(코덱스 감사 갭 fix) — 남은 3필드(WorkHour/ProcHour/SerialNoFrom)는 광역 모집단에서 실제
 * 다값이 확인돼(단위 불명 등) ownerRow/유도로는 채울 수 없었으나, Task 6에서 서비스 계약 필수
 * 입력필드로 확정돼 `workReport.mjs`의 `buildSaveRows()`가 사용자 입력을 검증 후 initialRow에
 * 실어 넘긴다 — 여기서도 나머지 17필드와 동일하게 그대로 옮긴다(게이트는 여전히 WR_CONTROL_VERIFIED
 * 하드게이트로 OFF, 이 배선은 통제 1건 PASS 이후를 대비한 것).
 */
function _wrHeaderFields(initialRow) {
  return {
    WorkOrderSeq: initialRow.WorkOrderSeq,
    WorkOrderSerl: initialRow.WorkOrderSerl,
    FactUnit: initialRow.FactUnit,
    WorkDate: initialRow.WorkDate,
    DeptSeq: initialRow.DeptSeq,
    WorkCenterSeq: initialRow.WorkCenterSeq,
    GoodItemSeq: initialRow.GoodItemSeq,
    ProcSeq: initialRow.ProcSeq,
    AssyItemSeq: initialRow.AssyItemSeq,
    ProdUnitSeq: initialRow.ProdUnitSeq,
    ProcRev: initialRow.ProcRev,
    OKQty: initialRow.OKQty,
    BadQty: initialRow.BadQty,
    ProdQty: initialRow.ProdQty,
    // Task 5 — ownerRow-소스 7필드(§1 확정, .206 22144/22144 완전 일치).
    WorkStartTime: initialRow.WorkStartTime,
    WorkEndTime: initialRow.WorkEndTime,
    WorkType: initialRow.WorkType,
    ChainGoodsSeq: initialRow.ChainGoodsSeq,
    IsProcQC: initialRow.IsProcQC,
    IsLastProc: initialRow.IsLastProc,
    IsPjt: initialRow.IsPjt,
    // Task 5 — WorkCondition1-6(ownerRow.WorkCond1-6 소스, buildSaveRows에서 ISNULL 보호 완료).
    WorkCondition1: initialRow.WorkCondition1,
    WorkCondition2: initialRow.WorkCondition2,
    WorkCondition3: initialRow.WorkCondition3,
    WorkCondition4: initialRow.WorkCondition4,
    WorkCondition5: initialRow.WorkCondition5,
    WorkCondition6: initialRow.WorkCondition6,
    // Task 5 — StdUnitOKQty/StdUnitBadQty/StdUnitProdQty(파생값 = OKQty/BadQty/ProdQty 복제, §1 확정).
    StdUnitOKQty: initialRow.StdUnitOKQty,
    StdUnitBadQty: initialRow.StdUnitBadQty,
    StdUnitProdQty: initialRow.StdUnitProdQty,
    // Task 5 — WorkerQty(리터럴 상수 0, ownerRow 동명 필드는 사망 소스라 미사용 — §1 확정).
    WorkerQty: initialRow.WorkerQty,
    RealLotNo: initialRow.RealLotNo,
    Remark: initialRow.Remark,
    EmpSeq: initialRow.EmpSeq,
    CustSeq: initialRow.CustSeq,
    // Task 6b — WorkHour/ProcHour/SerialNoFrom(§1-4 BLOCKED 해소, buildSaveRows가 검증 완료해 채워 넘김).
    WorkHour: initialRow.WorkHour,
    ProcHour: initialRow.ProcHour,
    SerialNoFrom: initialRow.SerialNoFrom,
    WorkingTag: initialRow.WorkingTag ?? 'A',
  };
}

/** ctx.workReportSeq가 유효한 채번값(양의 정수)이 아니면 throw — Check echo 회수 전에 도달하면 안 되는
 *  스텝들의 공용 가드(§4 브리지 무결성). */
function _requireWorkReportSeq(sp, ctx) {
  const seq = Number(ctx.workReportSeq);
  if (!Number.isInteger(seq) || seq <= 0) {
    throw new Error(
      `쓰기 체인 이상: ${sp} 도달 전 WorkReportSeq 미회수(${JSON.stringify(ctx.workReportSeq)}) — `
      + '_SPDSFCWorkReportCheck echo에서 회수돼야 한다 (롤백)',
    );
  }
  return seq;
}

/**
 * WR save 체인 스텝별 전용 봉투 빌더(순수함수, T3b) — `step`(WR_WRITE_CHAINS.save의 원소)과
 * `ctx`({initialRow, workReportSeq, lotRound})를 받아 그 스텝의 실제 DataBlock 계약(§3-1)에 존재하는
 * 키만 담은 행 배열을 반환한다. DB/네트워크 접촉 없음 — execWrSaveChain이 매 스텝 호출한다.
 *
 * 계약별 매핑 근거:
 *  · `_SCOMCloseItemCheck`(2639.DataBlock2) — ItemSeq는 GoodItemSeq(생산 대상 품목)에서(T3b CRITICAL #1
 *    "ord3 ItemSeq"). ServiceSeq/MethodSeq는 **bare 이름**으로 SAVE-PRIMARY 진입점(svc2000447/m1)을
 *    싣는다 — invoice 체인의 `_SCOMCloseCheck`(§11.3.2 "CheckServiceSeq가 아니라 bare ServiceSeq/
 *    MethodSeq를 커서 JOIN 키로 읽는다")와 동일 SP 계열(`_SCOM*Check`)이라 같은 미들티어 투영 관례를
 *    적용한 것 — `_SCOMCloseItemCheck` 자체의 소스 레벨 확증은 없다(concerns에 명시).
 *  · `_SPDSFCWorkReportCheck`(2909.DataBlock1) — WorkReportSeq는 **입력에 싣지 않는다**(§4: SP가
 *    `_SCOMCreateSeq`로 직접 채번). ctx.workReportSeq를 요구하지 않는다.
 *  · `_SPDSFCWorkReportSave`/`_SPDSFCWorkReportMatOutSave`(2909.DataBlock1) — Check echo로 회수된
 *    ctx.workReportSeq가 **필수**(§4). 없으면 throw(브리지 무결성 가드).
 *  · `_SLGLotNoMasterCheck`/`_SLGLotNoMasterSave`(4422.DataBlock1) — ItemSeq도 GoodItemSeq에서.
 *    `IsDelete`는 ord9 Lua `SetDataColFill(...,'IsDelete','1')`(§2-A) 재현 — ctx.lotRound===2일 때만
 *    '1', 1회차는 initialRow.IsDelete('0') 그대로. `UnitSeq`=ProdUnitSeq — Task 4 probe3(.206 실측,
 *    2026-07-23)로 확정: 물리 테이블 `_TLGLotMaster.UnitSeq`는 NOT NULL이고 `_SLGLotNoMasterSave`의
 *    WorkingTag='A' INSERT가 이를 ISNULL 보호 없이 그대로 사용한다(미충전 시 제약 위반). `_TPDSFCWorkReport.
 *    RealLotNo`로 `_TLGLotMaster.LotNo`를 역추적한 실측 15건(불일치 0)이 전부 `WR.ProdUnitSeq==Lot.UnitSeq`
 *    였다.
 *  · `_SCOMSourceDailySave`(3181.DataBlock1) — ToSeq=채번된 WorkReportSeq, ToQty=ProdQty. FromTableSeq=5
 *    (`_TPDSFCWorkOrder`)/ToTableSeq=6(`_TPDSFCWorkReport`)는 Task 4 probe1(.206 실측, 2026-07-23)로
 *    확정된 상수 — `_TComProgTable` 메타(ProgTableSeq 5/6) + `_TComSourceDaily WHERE PgmSeq=2002609`
 *    실적 56,834행 전량이 {FromTableSeq:5, ToTableSeq:6} 단일값(2중 확증). FromSeq/FromSerl은 같은 메타의
 *    ProgTableSeqColumn/SerlColumn(=WorkOrderSeq/WorkOrderSerl) 그대로. **이 4필드가 비면
 *    `_SCOMSourceDailySave` 소스(L274-283)의 `IF ISNULL(@ToTableSeq,0)=0 OR ISNULL(@FromTableSeq,0)=0
 *    BEGIN ... RETURN END` 가드에 걸려 진행연결(`_TComSourceDaily`) INSERT 자체가 조용히 스킵된다** —
 *    T3b concern #1이 우려했던 최악 케이스가 실제로 확정되어 fix.
 *  · `_SLGInOutDailyBatch`(2619.DataBlock1) — InOutType='130' 고정(§2-A ord15 Lua col-fill 재현,
 *    T3b CRITICAL #2). 필드명이 initialRow와 다른 것은 번역: WCSeq←WorkCenterSeq, InOutDate←WorkDate.
 *    ctx.workReportSeq를 요구한다(계약엔 WorkReportSeq 필드가 없지만, 실적 확정 후에만 입고를 반영해야
 *    하므로 브리지 게이트로 재사용 — 필드로 싣지 않고 가드로만 사용).
 * @param {{sp:string,serviceSeq:number}} step - WR_WRITE_CHAINS.save의 원소
 * @param {{initialRow:object, workReportSeq?:number|null, lotRound?:1|2}} ctx
 * @returns {object[]} 행 배열(항상 1행)
 * @throws {Error} 필요한 브리지 값(WorkReportSeq)이 아직 없는데 그 값이 필요한 스텝에 도달한 경우
 */
export function buildStepEnvelope(step, ctx) {
  const initialRow = ctx?.initialRow ?? {};
  switch (step.sp) {
    case '_SCOMCloseItemCheck': {
      const date = typeof initialRow.WorkDate === 'string' ? initialRow.WorkDate : undefined;
      return [{
        WorkingTag: 'A',
        ItemSeq: initialRow.GoodItemSeq,
        Date: date,
        DateYM: date ? date.slice(0, 6) : undefined,
        DeptSeq: initialRow.DeptSeq,
        FactUnit: initialRow.FactUnit,
        ServiceSeq: WR_CHAIN_ENTRY_SERVICE_SEQ.save, // bare 이름 — invoice 선례(CheckServiceSeq 아님)
        MethodSeq: 1, // svc2000447 MethodSeq=1 (SAVE-PRIMARY 진입점)
      }];
    }
    case '_SPDSFCWorkReportCheck':
      return [{ WorkingTag: 'A', ..._wrHeaderFields(initialRow) }];
    case '_SPDSFCWorkReportSave':
    case '_SPDSFCWorkReportMatOutSave': {
      const workReportSeq = _requireWorkReportSeq(step.sp, ctx ?? {});
      return [{ WorkingTag: 'A', ..._wrHeaderFields(initialRow), WorkReportSeq: workReportSeq }];
    }
    case '_SLGLotNoMasterCheck':
    case '_SLGLotNoMasterSave': {
      const isDelete = ctx?.lotRound === 2 ? '1' : (initialRow.IsDelete ?? '0');
      return [{
        WorkingTag: 'A',
        ItemSeq: initialRow.GoodItemSeq,
        LotNo: initialRow.RealLotNo,
        UnitSeq: initialRow.ProdUnitSeq,
        Qty: initialRow.ProdQty,
        CustSeq: initialRow.CustSeq,
        Remark: initialRow.Remark,
        IsProductItem: initialRow.IsProductItem ?? '1',
        IsDelete: isDelete,
      }];
    }
    case '_SCOMSourceDailySave': {
      const workReportSeq = _requireWorkReportSeq(step.sp, ctx ?? {});
      return [{
        WorkingTag: 'A',
        FromTableSeq: WR_SOURCE_DAILY_FROM_TABLE_SEQ,
        ToTableSeq: WR_SOURCE_DAILY_TO_TABLE_SEQ,
        FromSeq: initialRow.WorkOrderSeq,
        FromSerl: initialRow.WorkOrderSerl,
        ToSeq: workReportSeq,
        ToQty: initialRow.ProdQty,
      }];
    }
    case '_SLGInOutDailyBatch': {
      _requireWorkReportSeq(step.sp, ctx ?? {}); // 계약엔 필드 없음 — 실적 확정 후행 게이트로만 사용
      return [{
        WorkingTag: 'A',
        FactUnit: initialRow.FactUnit,
        DeptSeq: initialRow.DeptSeq,
        EmpSeq: initialRow.EmpSeq,
        WCSeq: initialRow.WorkCenterSeq,
        ProcSeq: initialRow.ProcSeq,
        CustSeq: initialRow.CustSeq,
        InOutDate: initialRow.WorkDate,
        InOutType: '130', // §2-A ord15 Lua SetDataColFill 재현
        // Task 5(wr_field_sourcing.md §2, probe5 BLOCKED 해소) — `.206` 실측: `_TLGInOutDaily WHERE
        // InOutType=130`(생산입고) 행은 시스템 전체 505,461/505,461건이 BizUnit=0(FactUnit/WorkCenter
        // 무관, 오늘 날짜 최신 행 포함 100% 일치). `_TDABizUnit`에 BizUnit=0 등록 자체가 없어(정식
        // 사업단위 코드가 아님) "해당없음" 센티널로 확정 — InOutType='130' 고정과 함께 상수로 채운다.
        BizUnit: 0,
      }];
    }
    default:
      throw new Error(`buildStepEnvelope: 미등록 스텝 SP(${step.sp}) — WR save 체인 전용 함수`);
  }
}

/**
 * SCM WR 저장(save) 전용 실행기(T3b) — `pages/api/scm/work-report/save.js`가 `execWrWriteChain(pool,
 * 'save', rows, userSeq)` 대신 이 함수를 호출한다. 스텝 시퀀스는 `WR_WRITE_CHAINS.save`(문서적 정본)
 * 순서 그대로 따르되, 매 스텝 `buildStepEnvelope(step, ctx)`로 fresh 봉투를 구성한다(echo 전파 없음).
 *
 * WorkReportSeq 브리지(§4): `_SPDSFCWorkReportCheck` 응답 echo에서 회수해 ctx에 저장, 이후
 * Save/MatOutSave/SourceDailySave/InOutDailyBatch 4스텝에 buildStepEnvelope를 통해 주입한다(각
 * 스텝은 값이 없으면 스스로 throw — `_requireWorkReportSeq`). Lot 1/2회차 구분(ctx.lotRound)은
 * `_SLGLotNoMasterCheck` 스텝을 만날 때마다 카운터를 올려 산출한다(Check/Save 쌍은 같은 회차 값 공유).
 *
 * Status≠0 롤백·단일 트랜잭션·스텝별 serviceSeq·게이트(isWrWriteEnabled)는 execWrWriteChain/_runChain과
 * 동일 계약을 유지한다(재사용은 하지 않지만 관측 가능한 동작은 그대로) — SP whitelist 검증도 동일.
 * @param {object} pool - mssql ConnectionPool
 * @param {object} initialRow - `workReport.mjs`의 `buildSaveRows(...)`가 만든 단일 저장 행(1건,
 *   소유검증+입력검증 완료 — WorkOrderSeq/WorkOrderSerl/FactUnit/DeptSeq/WorkCenterSeq/CustSeq/
 *   GoodItemSeq/ProcSeq/EmpSeq/WorkDate/OKQty/BadQty/ProdQty/RealLotNo/Remark/WorkingTag/IsDelete/
 *   IsProductItem 키 보유)
 * @param {number} userSeq - 로그인 사용자(LastUserSeq류 서버주입)
 * @param {object} [opts] - { gateFn?:()=>boolean } — execWrWriteChain과 동일 관례(위 JSDoc 참조).
 *   `save.js`는 opts 없이 호출해 항상 isWrWriteEnabled()(WR_CONTROL_VERIFIED 하드게이트)를 탄다.
 * @returns {Promise<{ok:true, rows:object[], workReportSeq:number}|{ok:false, rows:object[]}>}
 */
export async function execWrSaveChain(pool, initialRow, userSeq, opts) {
  const gate = opts?.gateFn ?? isWrWriteEnabled;
  if (!gate()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (SCM_WR_WRITE_ENABLED).');
  }
  const steps = WR_WRITE_CHAINS.save;
  const tx = new sql.Transaction(pool);
  let ctx = { initialRow: initialRow ?? {}, workReportSeq: null };
  let lotCheckCount = 0;
  try {
    await tx.begin();
    let lastRows = [];
    for (const step of steps) {
      if (!WR_WRITE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }

      let lotRound;
      if (step.sp === '_SLGLotNoMasterCheck') {
        lotCheckCount += 1;
        lotRound = lotCheckCount;
      } else if (step.sp === '_SLGLotNoMasterSave') {
        lotRound = lotCheckCount; // 직전 Check와 같은 회차
      }

      let stepRows = buildStepEnvelope(step, { ...ctx, lotRound });
      if ((step.sp === '_SPDSFCWorkReportSave' || step.sp === '_SPDSFCWorkReportMatOutSave') && ctx.checkEcho) {
        // 동일 스키마(2909) 스텝: 빌더 기반(검증된 입력) 위에 Check echo를 오버레이 — echo에만 있는
        // 채번값(GoodInSeq/QCSeq/WorkReportSeq 등)이 승계된다(원화면 K-WF echo 의미론).
        // CommonHeader 제어 필드는 _serializeRow가 재부여하므로 제거.
        const { Status, Result, IDX_NO, DataSeq, Selected, ROW_IDX, TABLE_NAME, ...echoFields } = ctx.checkEcho;
        stepRows = [{ ...stepRows[0], ...echoFields, WorkingTag: 'A' }];
      }
      // 통제 1건(2026-07-24)이 검출한 결함 수정: buildWriteEnvelope는 DataBlock2 하드코딩(MRP 전용) —
      // WR 체인은 스텝별 블록 계약(wr_save_contract.md §3-1: 2639 CloseItemCheck만 DataBlock2, 나머지 DataBlock1).
      // 블록 불일치 시 _SCAOpenXmlToTemp 적재 0행 → Check echo 0행 → 체인 중단(실측: WorkReportCheck rows=0).
      const stepBlock = step.block ?? 'DataBlock2';
      const xml = `<ROOT>${stepRows.map((row, i) => _serializeRow(stepBlock, row, i)).join('')}</ROOT>`;
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), ''); // save 체인 스칼라 게이트 없음(§7 판정 그대로)
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, WR_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[scm-wr-save] ${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[scm-wr-save] ${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }

      if (records.length === 0) {
        const isLastStep = step === steps[steps.length - 1];
        if (!isLastStep) {
          throw new Error(`쓰기 체인 이상: ${step.sp} 결과 0행 — 후속 단계 미실행 (롤백)`);
        }
      }

      if (step.sp === '_SPDSFCWorkReportCheck') {
        const echo = recordsToRows(records);
        const seq = Number(echo[0]?.WorkReportSeq);
        if (!Number.isInteger(seq) || seq <= 0) {
          throw new Error(
            `쓰기 체인 이상: _SPDSFCWorkReportCheck echo에 유효한 WorkReportSeq 없음`
            + `(${JSON.stringify(echo[0]?.WorkReportSeq)}) — 롤백`,
          );
        }
        // 통제 1건(2026-07-24 2차 시도)이 검출: Check는 WorkReportSeq 외에도 GoodInSeq(자동입고)·QCSeq
        // (최종공정 무검사) 등 후속 INSERT가 요구하는 채번값을 echo에만 싣는다(#temp UPDATE — SP 소스 말미).
        // 동일 스키마(2909.DataBlock1) 후속 스텝은 원화면 K-WF와 동일하게 echo 행을 그대로 입력으로 쓴다.
        ctx = { ...ctx, workReportSeq: seq, checkEcho: echo[0] };
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows, workReportSeq: ctx.workReportSeq };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

// ===========================================================================
// sl-parts-auto Phase 3 Task 3 — 출고확정 실행기(svc 2327 m7 GenDelvCfm, 화면 2002821).
// 계약 실측 정본: docs/erp-sl-parts-auto/probes/invoice_delvcfm_m7.md §1(10 ord 전수 — KWF
//   `_TCAServiceMethodKWF` 재조회)·§2(필드계약)·§3(WorkingTag='D' 원복 대칭성)·§4(음수재고 통제).
// 이 태스크(2026-07-24) 추가 원천검증: 위 probe 스크립트(lib/__smoke__/slDelvCfm.probe.mjs, READ-ONLY,
//   DML 0건)를 재실행해 원문(2,935줄)을 재확보하고, ord2/ord9의 실제 소비 필드를 SP 소스(sp_helptext)
//   직독으로 재확인했다(probe §2 요약표와 각주에 명시한 지점에서 갈린다 — SP 소스가 1차 증거).
// 게이트: SL_PARTS_AUTO_WRITE_DELV === 'true'(lib/slPartsAutoRun.mjs `isPartsAutoDelvWriteEnabled`,
//   엔진 게이트 `isInvoiceWriteEnabled`와 별개 — sl-invoice는 이미 운영 개방되어 있어 방어층으로
//   세지 않는다, runInvoiceStep의 `isPartsAutoInvoiceWriteEnabled` JSDoc과 동일 원칙).
//
// `_runChain`(134행, per-step `step.serviceSeq` 지원)을 직접 재사용하지 않는 이유는 `execWrSaveChain`
//   (1514행)과 동일하다: `_runChain`은 `buildWriteEnvelope`로 항상 단일 `<DataBlock2>` 봉투만 만드는데,
//   이 체인은 스텝마다 실제 소비 블록이 갈린다(ord2만 DataBlock2, 나머지 6스텝은 DataBlock1 — 아래
//   SL_INVOICE_DELVCFM_STEPS.block). execWrSaveChain의 "전용 실행기 + 스텝별 fresh 봉투" 패턴(단일
//   tx·per-step @ServiceSeq·hasErrorRows 기반 rollback은 _runChain과 동일 계약)을 그대로 따른다.
// ===========================================================================

/** svc 2327 m7(GenDelvCfm) 자신의 K-WF 식별자 — ord2 `_SCOMCloseItemCheck`(2639.DataBlock2)의 bare
 *  `ServiceSeq`/`MethodSeq` 커서 JOIN 키(`_TCOMClosingDefineService`). 2026-07-24 재실측
 *  (`EVDMCommon.dbo._TCAServiceMethodKWF` ord1 Lua 원문, svc2327/m7 자신)로 이 K-WF 자신의
 *  self-identity(2327/7)임을 확증 — invoice create 체인의 `_SCOMCloseCheck`(2327/2, §11.3.2)와
 *  동일 패턴("bare 이름 + 자기 K-WF의 ServiceSeq/MethodSeq를 등록값 조인키로 넘긴다"). ord1 Lua 원문:
 *    SetDataColFill(inputData,'DataBlock2','CheckServiceSeq', base.serviceSeq)  -- base=자기 자신
 *    SetDataColFill(inputData,'DataBlock2','CheckMethodSeq',  base.methodSeq)
 *    SetDataColFill(inputData,'DataBlock2','CheckBizUnit', GetValueFromXmlData(inputData,'DataBlock1','CheckBizUnit',0))
 *    SetDataColFill(inputData,'DataBlock2','CheckDate',    GetValueFromXmlData(inputData,'DataBlock1','CheckDate',0))
 *    SetDataColFill(inputData,'DataBlock2','CheckDeptSeq', GetValueFromXmlData(inputData,'DataBlock1','CheckDeptSeq',0))
 *  `CheckBizUnit`/`CheckDate`/`CheckDeptSeq`는 svc2327 자신의 DataBlock1 스키마에 실존하는 hidden
 *  필드(2026-07-24 CrTableSQL 재확인)이고 화면의 `BizUnit`/`InvoiceDate`/`DeptSeq`를 미러링한다(정확한
 *  화면측 바인딩 수식은 확인불가 — §5 관례상 동일 소스로 간주, invoice create ord4 선례와 동형).
 *  미들티어가 `Check` 접두어를 벗겨 bare `ServiceSeq`/`MethodSeq`/`BizUnit`/`Date`/`DeptSeq`로
 *  `_SCOMCloseItemCheck`(2639.DataBlock2)에 투영함은 invoice create §11.4가 이미 확증한 관례와
 *  동일 SP 계열(`_SCOM*Check`)이라 그대로 적용한다. 웹은 이 미들티어를 우회하므로 bare 이름 +
 *  self-identity 값으로 처음부터 만든다.
 */
const DELVCFM_KWF_SERVICE_SEQ = 2327;
const DELVCFM_KWF_METHOD_SEQ = 7;

/** ord9 `_SLGInOutDailyBatch`의 서비스(§1.3 KWF 재조회 `@ServiceSeq 2619` 실측). */
const IN_OUT_DAILY_BATCH_SERVICE_SEQ = 2619;

/**
 * ord9 `_SLGInOutDailyBatch`의 `InOutType` — `.206` 실측(2026-07-24, `_TLGInOutDaily` JOIN
 * `_TSLInvoice`, `InOutType BETWEEN 10 AND 19` 분포): **10=200,407행(99.2%) / 11=1,601행(0.8%)**.
 * 중첩 SP `_SLGInOutDailyINSERT` 소스(2026-07-24 sp_helptext 재확인)가 `InOutType BETWEEN 10 AND 19`
 * 전량을 `_SLGInOutDailyForInvoice`(거래명세서 반영) 단일 분기로 디스패치함은 확인했으나, 10과 11을
 * 가르는 판별식은 화면 그리드 바인딩(2002821 자신의 UI, SP 밖)이라 이 조사 범위에서 확인불가(§5류
 * 항목) — 지배값(10, 99.2%)을 sl-parts-auto의 표준 거래명세서 경로 기본값으로 채택한다(이 파이프라인은
 * 부품판매 표준 출고만 다루고 반품/특수 출고구분은 대상이 아니다).
 * ⚠ Task 6 `.226` NET-ZERO에서 실제 반영된 `_TLGInOutDaily.InOutType`이 10인지 확인 필요(정직 게이트).
 *
 * `_SLGInOutDailyForInvoice` 소스 실측(중요 사실 — DataBlock1 최소 필드 근거): `_TLGInOutDaily`/
 * `_TLGInOutDailyItem` INSERT는 우리 envelope의 `A.InOutType`/`A.InOutSeq`(JOIN 키, `A.InOutSeq =
 * B.InvoiceSeq`)만 쓰고 나머지 전 컬럼(BizUnit/InvoiceNo/DeptSeq/EmpSeq/InvoiceDate/CustSeq/Remark류,
 * 라인 ItemSeq/Qty/WHSeq류)은 `_TSLInvoice`/`_TSLInvoiceItem`(InOutSeq=InvoiceSeq로 재직독)에서
 * 가져온다 — 즉 **InOutSeq=InvoiceSeq**이고 ord9 DataBlock1은 `{WorkingTag, InOutSeq, InOutType}`
 * 3필드만 실제로 소비된다. probe §2.2가 나열한 BizUnit/InOutDate/DeptSeq/EmpSeq는 InOutType=130(WR
 * 생산입고, `_SLGInOutDailyForWorkReport`) 등 *다른* 분기에서만 쓰이는 필드로, 10-19 분기(거래명세서)
 * 에서는 `_SCAOpenXmlToTemp`가 스키마에 담되 이 INSERT문이 그냥 읽지 않아 무해 — 정확성을 위해 굳이
 * 보내지 않는다(과잉 필드 전송 방지, WHEmpCheck 선례의 "7열 스키마 초과 필드는 조용히 버려짐"과 동형
 * 리스크 회피).
 */
const DELVCFM_INOUT_TYPE = 10;

/**
 * 출고확정 체인 스텝 정의 — probe §1.3(10 ord, Lua 3스텝 제외 실행 SP 7종) 그대로. `block`은 각 SP의
 * `EXEC dbo._SCAOpenXmlToTemp(..., 'DataBlockN', ...)` 실측(SP 소스 2026-07-24 재확인)과 정확히 일치.
 * `serviceSeq`는 §1.3 KWF 재조회(`_TCAServiceMethodKWF WHERE ServiceSeq=2327 AND MethodSeq=7`)의
 * `ProcessServiceSeq` 원문 — invoice create 체인의 기존 상수를 그대로 재사용한다(같은 서비스가
 * 여러 화면의 K-WF에서 공유됨, ref_kwf_per_step_serviceseq).
 */
export const SL_INVOICE_DELVCFM_STEPS = [
  { sp: '_SCOMCloseItemCheck', serviceSeq: CLOSE_CHECK_SERVICE_SEQ, block: 'DataBlock2' }, // ord2 (2639)
  { sp: '_SSLInvoiceDelvCfmCheck', serviceSeq: INVOICE_DEFAULT_SERVICE_SEQ, block: 'DataBlock1' }, // ord3 (2328)
  { sp: '_SCOMConfirmCheck', serviceSeq: CONFIRM_SERVICE_SEQ, block: 'DataBlock1' }, // ord5 (2609)
  { sp: '_SSLInvoiceDelvCfmSave', serviceSeq: INVOICE_DEFAULT_SERVICE_SEQ, block: 'DataBlock1' }, // ord6 (2328)
  { sp: '_SSLDeleteInvoiceOutSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord7 (4784)
  { sp: '_SLGInOutDailyBatch', serviceSeq: IN_OUT_DAILY_BATCH_SERVICE_SEQ, block: 'DataBlock1' }, // ord9 (2619)
  { sp: '_SSLCreateInvoiceOutSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord10 (4784)
];

/** 출고확정 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 7종) */
export const SL_INVOICE_DELVCFM_SP_WHITELIST = new Set(SL_INVOICE_DELVCFM_STEPS.map((s) => s.sp));

/**
 * 스텝별 fresh 봉투 빌더(순수함수) — `sp`(SL_INVOICE_DELVCFM_STEPS의 원소 SP명)와 `ctx`를 받아 그
 * 스텝의 실제 DataBlock 계약(SP 소스 2026-07-24 재확인)에 존재하는 키만 담은 행 배열을 반환한다.
 * DB/네트워크 접촉 없음 — execInvoiceDelvCfmChain이 매 스텝 호출한다.
 *
 * 필드 근거(SP별, sp_helptext 2026-07-24 직독):
 *  · `_SCOMCloseItemCheck`(2639.DataBlock2, N행=distinct ItemSeq) — WHILE 루프가 `#TCOMCloseItemCheck
 *    AS A JOIN _TCOMClosingDefineService AS B ON A.ServiceSeq=B.ServiceSeq AND A.MethodSeq=B.MethodSeq`로
 *    시작하므로 `ServiceSeq`/`MethodSeq`(self-identity, 위 상수)가 필수. `ItemSeq`는 `_TDAItem` 조인키.
 *    `Date`/`DateYM`은 마감판정 원천(비면 폴백 `LEFT(Date,6)`). `BizUnit`은 `_TCOMClosingDefine.
 *    Level1DataBlock='BizUnit'`일 때 동적 SQL이 그대로 `UnitSeq` 원천으로 쓴다(§ClosingSeq 60/63/64
 *    선례와 동형). `DeptSeq`는 스키마엔 있으나 WHERE 절에서 직접 참조되지 않음(안전하게 동봉).
 *    `Level1DataBlock`/`Level2DataBlock`/`SMUnitSeq`류(probe §2.2가 열거)는 **캐리어가 아니라
 *    `_TCOMClosingDefine`(closing definition 메타)에서 온다** — SELECT...INTO #Temp의 `C.*` 별칭,
 *    caller가 보낼 필요 없음(probe 요약과 실제 SP 소스가 갈리는 지점 — 소스가 1차 증거).
 *    중복 ItemSeq는 distinct 처리(§WHILE 루프가 집합 판정이라 중복행=동일 결과, invoice create
 *    `buildInvoiceWHEmpCheckRows` 선례와 동일 근거).
 *  · `_SSLInvoiceDelvCfmCheck`(2328.DataBlock1) — `InvoiceSeq`(필수 키) + **`IsDelvCfm`**(목표 상태,
 *    체크1 로직 `WHERE (A.IsDelvCfm<>'1' AND B.IsDelvCfm<>'1') OR (A.IsDelvCfm='1' AND B.IsDelvCfm='1')`
 *    이 목표=현재 상태 일치 시 "이미 진행되어 처리할 수 없습니다" Status≠0을 낸다 — probe §2.2가
 *    `IsDelvCfm`을 누락했으나 소스상 필수, 이 실행기가 보완). `WorkingTag`는 SP 내부에서 무조건
 *    `'U'`로 재설정되어 무해.
 *  · `_SCOMConfirmCheck`(2609.DataBlock1) — `CfmSeq`=invoiceSeq/`CfmSerl`=0/`CfmSubSerl`=0(확정
 *    레지스트리 조인키, `_TSLInvoice_Confirm`). `TableName`은 실제로는 `@PgmSeq`(2002821, 상수 고정)
 *    기반 `_TCOMConfirmPgm` 조회로 즉시 재대입되는 **죽은 입력**(소스 실측: `SELECT @TableName=
 *    TABLENAME FROM #TCOMConfirm` 직후 덮어씀)이나 `buildInvoiceConfirmCreateRows` 선례와 동형을
 *    유지하기 위해 그대로 싣는다(무해 — 함수 전달 인자 아님, 값 없이도 정상 동작).
 *  · `_SSLInvoiceDelvCfmSave`(2328.DataBlock1) — `InvoiceSeq`(키)+`IsDelvCfm`(값)만 UPDATE에 쓰인다.
 *    ★ **`WorkingTag`는 이 스텝에서 forced-'A'가 아니라 caller의 실제 값을 그대로 보낸다** —
 *    probe §3 ord6(중첩) 확정 사실: 이 SP는 `WorkingTag`를 강제 재설정하지 않아(`--UPDATE ... SET
 *    WorkingTag='U'`가 주석처리됨) 우리가 보낸 원본 'A'/'D'가 그대로 내부 `EXEC _SCOMLog`의
 *    `WHERE WorkingTag IN ('U','D') AND Status=0` 가드에 도달한다 — `'A'`는 이 가드를 통과 못해
 *    `_TSLInvoiceLog` 미기록(무로그, 정상), `'D'`만 기록(감사행, §3 결론). 다른 모든 create 체인
 *    (invoice/poreq)이 WorkingTag='A' 서버강제였던 것과 **의도적으로 다른** 지점 — 서버강제하면
 *    D 원복 시 감사로그가 전혀 안 남아 probe §3 원복 대칭성 판정 자체가 깨진다.
 *  · `_SSLDeleteInvoiceOutSum`/`_SSLCreateInvoiceOutSum`(4784.DataBlock1, 스키마: OrderSeq/
 *    InvoiceSeq/SalesSeq/BillSeq/ReceiptSeq/IsDelvCfm) — `InvoiceSeq`+`IsDelvCfm`만 실사용
 *    (TOP 1 스칼라 대입, §2.2). `IsDelvCfm='0'`이면 Delete가 `_SSLInvoiceOutSum 'D'` 발화,
 *    `IsDelvCfm='1'`이면 Create가 `_SSLInvoiceOutSum 'A'` 발화 — WorkingTag는 미사용.
 *  · `_SLGInOutDailyBatch`(2619.DataBlock1) — 위 DELVCFM_INOUT_TYPE JSDoc 참조. `WorkingTag`는
 *    `SELECT @WorkingTag = WorkingTag FROM #TLGInOutDailyBatch`로 스텝 내부 지역변수를 즉시
 *    덮어써 `IF @WorkingTag IN ('D','U')`→DELETE / `IN ('U','A')`→INSERT 분기를 결정한다
 *    (핵심 분기 — caller 원본 A/D 필수).
 * @param {string} sp - SL_INVOICE_DELVCFM_STEPS 원소의 SP명
 * @param {{workingTag:'A'|'D', invoiceSeq:number, isDelvCfm:'0'|'1', items:object[], header:object}} ctx
 * @returns {object[]} 행 배열
 * @throws {Error} 미등록 SP(이 체인 전용 함수 — 다른 체인 SP를 넣으면 throw)
 */
export function buildDelvCfmStepRows(sp, ctx) {
  const { workingTag, invoiceSeq, isDelvCfm, items, header } = ctx ?? {};
  switch (sp) {
    case '_SCOMCloseItemCheck': {
      const date = String(header?.InvoiceDate ?? '');
      const dateYM = /^\d{8}$/.test(date) ? date.slice(0, 6) : undefined;
      const bizUnit = Number(header?.BizUnit);
      const deptSeq = Number(header?.DeptSeq);
      const seen = new Set();
      const rows = [];
      for (const it of items ?? []) {
        const itemSeq = Number(it?.ItemSeq);
        if (!Number.isInteger(itemSeq) || itemSeq <= 0) continue; // 품목키 이상 라인 skip
        if (seen.has(itemSeq)) continue; // distinct — WHILE 루프 집합판정이라 중복=동일 결과
        seen.add(itemSeq);
        rows.push({
          WorkingTag: workingTag,
          ItemSeq: itemSeq,
          Date: date || undefined,
          DateYM: dateYM,
          BizUnit: Number.isFinite(bizUnit) ? bizUnit : undefined,
          DeptSeq: Number.isFinite(deptSeq) ? deptSeq : undefined,
          ServiceSeq: DELVCFM_KWF_SERVICE_SEQ,
          MethodSeq: DELVCFM_KWF_METHOD_SEQ,
        });
      }
      return rows;
    }
    case '_SSLInvoiceDelvCfmCheck':
    case '_SSLInvoiceDelvCfmSave':
    case '_SSLDeleteInvoiceOutSum':
    case '_SSLCreateInvoiceOutSum':
      return [{ WorkingTag: workingTag, InvoiceSeq: invoiceSeq, IsDelvCfm: isDelvCfm }];
    case '_SCOMConfirmCheck':
      return [{
        WorkingTag: workingTag,
        TableName: INVOICE_CONFIRM_TABLE_NAME, // '_TSLInvoice' — 죽은 입력이나 선례 동형 유지(위 JSDoc)
        CfmSeq: invoiceSeq,
        CfmSerl: 0,
        CfmSubSerl: 0,
      }];
    case '_SLGInOutDailyBatch':
      return [{ WorkingTag: workingTag, InOutSeq: invoiceSeq, InOutType: DELVCFM_INOUT_TYPE }];
    default:
      throw new Error(`buildDelvCfmStepRows: 미등록 스텝 SP(${sp}) — 출고확정 체인 전용 함수`);
  }
}

/**
 * ord2/ord9 envelope 구성에 필요한 최소 필드 fresh 직독 — `execInvoiceDelvCfmChain`은 `invoiceSeq`만
 * 받으므로(클라 입력 불신, 브리프 지시) 매 호출 DB에서 재조회한다.
 *
 * 조회 방식 선택 근거(svc 2327 m6 점프조회 vs `_TSLInvoice`/`Item` 직독, 브리프가 요구한 결정):
 * 필요 필드는 헤더 `BizUnit`/`InvoiceDate`/`DeptSeq`/`SMSalesCrtKind`(전부 `_TSLInvoice`의 실컬럼,
 * svc2328 DataBlock1 101열 스키마에도 bare 이름 그대로 존재) + 라인 `ItemSeq`(distinct)뿐이다(위
 * buildDelvCfmStepRows JSDoc 참조 — ord9는 InvoiceSeq만 있으면 되고 `_SLGInOutDailyForInvoice`가
 * 나머지를 자체 재직독한다). m6 점프조회(`_SSLOrderQuery`류, slPartsAutoRun.mjs `execJumpSp` 패턴)는
 * **수주→명세서 신규 조립**(101/106열 풀 스키마 파싱 왕복)용으로 설계됐고, 이미 존재하는 명세서의
 * 부분 필드 5개 재확인에는 과잉이다 — 직독이 더 저렴하고 정확하다(조회 SP를 거치며 케이싱/투영이
 * 갈릴 여지도 없앤다).
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} invoiceSeq
 * @returns {Promise<{header:object, items:object[]}>}
 * @throws {Error} invoiceSeq에 해당하는 명세서가 없으면
 */
async function _queryInvoiceForDelvCfm(pool, invoiceSeq) {
  const headerResult = await pool.request()
    .input('invoiceSeq', sql.Int, invoiceSeq)
    .query(`
      SELECT InvoiceSeq, BizUnit, InvoiceDate, DeptSeq, SMSalesCrtKind, IsDelvCfm
        FROM _TSLInvoice WITH (NOLOCK)
       WHERE CompanySeq = 1 AND InvoiceSeq = @invoiceSeq`);
  const header = headerResult.recordset?.[0] ?? null;
  if (!header) {
    throw new Error(`execInvoiceDelvCfmChain: InvoiceSeq=${invoiceSeq} 명세서를 찾을 수 없습니다`);
  }
  const itemsResult = await pool.request()
    .input('invoiceSeq', sql.Int, invoiceSeq)
    .query(`
      SELECT DISTINCT ItemSeq
        FROM _TSLInvoiceItem WITH (NOLOCK)
       WHERE CompanySeq = 1 AND InvoiceSeq = @invoiceSeq`);
  return { header, items: itemsResult.recordset ?? [] };
}

/**
 * 2002821 출고확정/취소 실행기 — svc 2327 m7(GenDelvCfm) 전용 재현(probe invoice_delvcfm_m7.md §1,
 * 10 ord/실행 SP 7종). sl-parts-auto Phase 3 Task 3 — 부품판매 파이프라인의 출고확정 단계.
 *
 * ⚠ `workingTag='D'`는 통제/NET-ZERO 원복 **전용**이다(브리프 명시) — run API(sl-parts-auto
 *   오케스트레이터)는 항상 `'A'`만 호출해야 한다. `'A'`/`'D'` 외 값은 서버가 즉시 throw한다
 *   (화이트리스트 강제, 호출자 신뢰 안 함).
 *
 * ⚠ `_TSLInvoiceLog` 감사행(probe §3 ord6 중첩 `_SCOMLog`) — `WorkingTag IN ('U','D')`일 때만
 *   발화하고 `'A'`(정상 출고확정)일 때는 조용히 no-op(운영 실측: LogType 분포 A=0건/U=637,373/
 *   D=19,011). 즉 **A→D 왕복마다 `_TSLInvoiceLog`에 로그 1행이 영구 남고 이는 정상**(감사로그 성격,
 *   probe §3 결론) — Task 6 NET-ZERO 게이트는 이 테이블만 "행수 증가 허용" 예외로 처리해야 한다.
 *
 * ⚠ ord9 `_SLGInOutDailyBatch` 내부 `_SLGInOutMinusCheck`(음수재고 통제, probe §4)는 **사후검증**이라
 *   DELETE/INSERT 자체를 막지 않고 `#TLGInOutDailyBatch.Status`만 에러로 세팅한다 — 그러나 이 Status는
 *   `_SLGInOutDailyBatch`가 최종 `SELECT * FROM #TLGInOutDailyBatch; RETURN`으로 그대로 반환하므로
 *   (SP 소스 2026-07-24 재확인), 이 실행기의 `hasErrorRows()` 판정이 **이 스텝 자신의 반환행에서**
 *   위반을 정확히 잡아 `tx.rollback()`으로 이미 반영된 재고 변경을 포함해 전체를 되돌린다 — SP의
 *   자동 롤백에 의존하지 않고 우리 tx 경계가 책임진다(브리프 지시사항 그대로 충족).
 *
 * ⚠ 2002821 m23 ex4 Lua 사전가드(`BizUnit≠31 AND AssetName='제품'`이면 SerialNo/LotNo 필수)는 이
 *   실행기가 이식하지 않는다 — [Task 3 리뷰 반영, 2026-07-24 실측] sl-parts-auto 대상 모집단
 *   (`UMOrderKind=8022003`×`SMExpKind=8009001`×`Confirm.CfmCode=1`×`WHSeq=782`, 전체기간 113,761라인)
 *   실측 결과 `BizUnit`은 100% `5`(31 아님 — sl-credit probe의 "bizUnit=31"은 별개 조사(특정 거래처
 *   여신조회)의 파생값이라 이 모집단에 적용 안 됨, 정정)이고 **`AssetName='제품'` 라인은 0/113,761건
 *   (전량 원자재/반제품/중장비임대서비스/서비스/상품)** — 술어의 `AssetName='제품'` 조건이 항상 거짓이라
 *   AND 전체가 항상 거짓, 가드가 구조적으로 발화 불가함을 확인했다(상세: probe invoice_delvcfm_m7.md §5).
 *
 * 단일 tx. 어느 스텝이든 `Status≠0` → rollback + `{ok:false, rows}`.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{invoiceSeq:number, workingTag:'A'|'D'}} payload
 * @param {number} userSeq - 로그인 사용자
 * @returns {Promise<{ok:true, rows:object[]}|{ok:false, rows:object[]}>}
 */
export async function execInvoiceDelvCfmChain(pool, payload, userSeq) {
  if (!isPartsAutoDelvWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_DELV).');
  }
  const { invoiceSeq, workingTag } = payload ?? {};
  if (workingTag !== 'A' && workingTag !== 'D') {
    throw new Error(
      `execInvoiceDelvCfmChain: workingTag는 'A' 또는 'D'만 허용됩니다 (받은 값: ${JSON.stringify(workingTag)})`,
    );
  }
  const seq = Number(invoiceSeq);
  if (!Number.isInteger(seq) || seq <= 0) {
    throw new Error(`execInvoiceDelvCfmChain: invoiceSeq가 유효하지 않습니다 (${JSON.stringify(invoiceSeq)})`);
  }

  const { header, items } = await _queryInvoiceForDelvCfm(pool, seq);

  // m24 Lua 디스패처 재현(probe §1.2): SMSalesCrtKind='8017001'이면 svc2327/m8(SalesDelv, 운영실적
  // 0건 사문)로 갈라져야 하는 경로 — 이 실행기는 m7(GenDelvCfm)만 구현하므로 잘못된 체인 오적용을
  // 막는다(조용히 진행하는 대신 fail-loud).
  if (String(header.SMSalesCrtKind ?? '') === '8017001') {
    throw new Error(
      `execInvoiceDelvCfmChain: InvoiceSeq=${seq}는 SMSalesCrtKind=8017001(SalesDelv 대상)이라 `
      + '이 실행기(GenDelvCfm/m7) 범위 밖입니다',
    );
  }

  const isDelvCfm = workingTag === 'A' ? '1' : '0';

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const step of SL_INVOICE_DELVCFM_STEPS) {
      if (!SL_INVOICE_DELVCFM_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const rows = buildDelvCfmStepRows(step.sp, { workingTag, invoiceSeq: seq, isDelvCfm, items, header });
      const xml = `<ROOT>${rows.map((row, i) => _serializeRow(step.block, row, i)).join('')}</ROOT>`;
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), ''); // 스칼라 게이트 없음 — 전 스텝 per-row 값으로 구동
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, INVOICE_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[sl-delvcfm-write] ${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[sl-delvcfm-write] ${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

// ===========================================================================
// 3569 세금계산서(Bill) 저장(m3)/삭제(m22) 체인 — sl-parts-auto Phase 4 Task 3.
// 계약 정본: docs/erp-sl-parts-auto/probes/screen_3569_bill.md(P0, §2 m3 20스텝·§3 채번·§4 NOT NULL·
//   §6 케이싱·§7 m22 11스텝) + docs/erp-sl-parts-auto/probes/invoice_to_bill_jump.md(§1 SourceDaily
//   상충해소·§6 Step0 미공급17필드 3분류: ②16건 파생확정/③1건(OppAccSeq) 확인불가).
// 러너 패턴: `_runChain`(134행)을 직접 재사용하지 않는 이유는 execWrSaveChain(1519행)/
//   execInvoiceDelvCfmChain(1860행)과 동일 — `_runChain`은 단일 DataBlock2 봉투만 만드는데, 이 체인은
//   스텝마다 DataBlock1(헤더/Sales/Relation)·DataBlock2(Sales아이템/CloseItem)·DataBlock3(Bill아이템)
//   3종을 오간다(§ 아래 BILL_SAVE_STEPS의 block 필드, `_SCAOpenXmlToTemp` 원문 grep으로 20개 전부 확인).
//   "전용 실행기 + 스텝별 fresh 봉투 + 단일 tx + per-step @ServiceSeq + hasErrorRows 롤백" 계약은 그대로 따른다.
//
// ⚠ [정직성 명시 — WR_CONTROL_VERIFIED(1169행) 선례와 동일 패턴] 이 체인은 **구조**(20개 SP명·순서·
//   per-step @ServiceSeq·DataBlock 번호·Bill/Sales 양쪽 채번브리지)는 P0 §2/§3 + 원문 재조회(sp_helptext,
//   `_SCAOpenXmlToTemp` 호출 grep)로 전부 확정됐으나, 아래 스텝들의 **필드 완결성**은 이번 Task 3의
//   Step 0 범위(Bill 초안 미공급 17필드 공급원) 밖이라 별도 확인이 필요하다:
//   · ord9/ord16 `_SSLSalesItemCheck`/`_SSLSalesItemSave` — `_TSLSalesItem` NOT NULL 25열 중
//     ItemSeq/UnitSeq/STDUnitSeq/STDQty/WHSeq/LotNo/SerialNo/MngSalesSerl/IsSetItem 9종은 Task2의 Bill
//     초안(payload.items)에 없다(Bill 초안은 `_TSLBillItem` 계약만 다뤄 direct 7종뿐). 이 실행기는 이
//     9종을 `item.<필드명>`으로 그대로 통과시킨다(caller가 확장 payload를 줄 수 있게).
//     ⚠ **정정(코드리뷰 반영, 2026-07-26 sp_helptext 재조회로 원문 재검증 — 아래는 정정 전의 틀린
//     주장이었다)**: "SP 자신의 '필수입력 데이터' 가드가 Status≠0을 내고 롤백한다"는 **사실이 아니다**.
//     `_SSLSalesItemCheck`의 "필수데이터체크"(원문 L228-241, `_raw` 재조회)는 `SalesSeq IS NULL`만
//     검사하고 ItemSeq/WHSeq 등은 검사하지 않는다. "체크1"(L70-89, 창고 가드)도
//     `ISNULL(C.WHSeq,0)<>0`으로 게이트돼 있어 WHSeq가 미공급(0/NULL)이면 가드 자체가 **미발화**한다
//     (원문 주석: "거래명세서 없이 세금계산서만 끊을 때를 생각해서 추가됨" — 이 예외는 782 파이프라인처럼
//     항상 실제 거래명세서 라인에서 출발하는 흐름에는 해당하지 않는다). 그리고 `_SSLSalesItemSave`의
//     INSERT(원문 L453-476)는 전 컬럼을 `ISNULL(...,0)`/`ISNULL(...,'')`로 래핑하므로 ItemSeq/WHSeq가
//     비어도 `@@ERROR=0`인 채 **ItemSeq=0·WHSeq=0인 가짜 행이 조용히 커밋**된다. 따라서 이 실행기는
//     트랜잭션을 열기 전 `assertSalesItemLineFields`(아래 정의)로 9종 중 0-불가 5종(ItemSeq/UnitSeq/
//     STDUnitSeq/STDQty/WHSeq)을 앱 레이어에서 직접 막는다 — LotNo/SerialNo는 빈 문자열이 실측상
//     정상값(로트/시리얼 미관리 품목 다수)이라 막지 않고, MngSalesSerl/IsSetItem은 SP가 각각 0/공백을
//     정상 기본값으로 취급(SP가 IsSetItem을 아예 무시하고 항상 빈값으로 저장)하므로 막지 않는다.
//   · ord17 `_SCOMSourceDailySave` — `opts.sourceLinks` 미지정 시 스킵(BLANK 가드, invoice create
//     체인 선례와 동형). 지정 시 FromTableSeq=18(`_TSLInvoiceItem`)/ToTableSeq=20(`_TSLSalesItem`)
//     (invoice_to_bill_jump.md §1.3 evidence③ 확정)로 링크를 만든다.
//   · ord24 `_SLGInOutDailyBatch`의 `InOutType` — Task 6/Task 6b `.226`+`.206` 실측으로 **20 확정**
//     (아래 `BILL_INOUT_TYPE` JSDoc 참조). invoice DELVCFM의 10과는 다른 별개 분기(계산서 전용)로
//     확인됐다.
//   → 게이트(`SL_PARTS_AUTO_WRITE_BILL`)는 기본 OFF, 위 항목들이 Task 6류 재확인을 거치기 전 개방 금지.
// ===========================================================================

export const BILL_PGM_SEQ = 3569;

/** m3(Save) 자신의 K-WF self-identity — `_TCAPgmMethodItem`(PgmSeq=3569, PgmMethodSeq=3) 등록값
 *  (P0 §2 표: "3 | Save | 2653 | 4"). `_SCOMCloseCheck`(ord3)가 bare `ServiceSeq`/`MethodSeq`로 읽는
 *  커서 조인키 — invoice create 체인의 `CLOSE_CHECK_KWF_SERVICE_SEQ`(2327/2, 666행)와 동일 패턴,
 *  "이 K-WF 자신"을 가리키는 값이라 화면마다 다르다. */
const BILL_KWF_SELF_SERVICE_SEQ = 2653;
const BILL_KWF_SELF_METHOD_SEQ = 4;

/** ord7/9/15/16 Sales(매출) Check/Save 전용 서비스 — P0 §2 "@ServiceSeq 2629" 실측. */
const BILL_SALES_SERVICE_SEQ = 2629;
/** ord10/12/20/21 Bill(세금계산서) 자신의 Check/Save 서비스 — P0 §2 "@ServiceSeq 2637" 실측. */
const BILL_SERVICE_SEQ = 2637;
/** ord14/22 `_TSLSalesBillRelation`(계산서-매출 상계) Check/Save 서비스 — P0 §2 "@ServiceSeq 3048" 실측. */
const BILL_RELATION_SERVICE_SEQ = 3048;
/** ord18 `_SSLSetItemSalesAppSave`(세트품목 재전개) 서비스 — P0 §2 "@ServiceSeq 3151" 실측. */
const BILL_SET_ITEM_SERVICE_SEQ = 3151;

/** ord24 `_SLGInOutDailyBatch`의 `InOutType` — **20으로 확정**(Phase 4 Task 6 `.226` 실측: 데스크톱
 *  기존 계산서 BillSeq=280737의 `_TLGInOutDaily WHERE InOutSeq=SalesSeq` 실값 = 20 + Task 6b `.206`
 *  다건 재확인: WHSeq=782 population 22,566건 전량(100%) 중 InOutType=20이 22,566건 전부에 존재,
 *  210/270은 극소수(67/5건, <0.3%) 라인에 부가로만 등장 — 20을 대체하지 않는 별개 이벤트로 판단,
 *  slpp4-task6b-report.md §실험2). invoice DELVCFM의 10과 값이 다르다는 우려(다른 업무 이벤트라 다른
 *  분기로 디스패치될 위험)는 이 실측으로 해소됐다.
 *
 *  ⚠ **재고 이중차감 우려 — 검증 완료(Phase 4 Task 4, invoice_to_bill_jump.md §10)**: InOutType=10
 *  (출고확정)과 20(계산서저장)이 `_TLGInOutDailyItem`에 동일 ItemSeq/OutWHSeq/Qty/STDQty로 공존하는
 *  것은 사실이나, `_TLGWHStock`/`_TLGLotStock`은 `FunctionWHSeq`가 PK의 일부인 내부이체 원장이라
 *  `FunctionWHSeq` 구분 없이 `STDOutQty`를 단순 SUM하면 이중으로 보인다. `FunctionWHSeq`별로 뜯어보면
 *  주창고(`FunctionWHSeq=0`)는 InOutType=10만 반영(순물리출고, InOutType=20 기여 0)하고, InOutType=20은
 *  서브로케이션(`FunctionWHSeq≥785`)에서 `InQty=OutQty`(net 0) 내부이체로만 나타난다 — **`.206` 6개
 *  품목·기간 산술대조 전부 예외 없이 이 패턴**(§10.2)이었고, `.226` 3점 스냅샷 쓰기실험(§10.3, 2회
 *  재현)도 계산서저장 전후 `_TLGWHStock`/`_TLGLotStock` byte-identical(무변화)이었다. **결론: 이중차감
 *  아님** — 물리적 재고는 출고확정(10) 시점에 단 한 번만 차감된다. `BILL_INOUT_TYPE=20` 반영은 안전. */
const BILL_INOUT_TYPE = 20;

/** 헤더 미공급 15필드 중 파생규칙이 확정된 14필드의 상수 기본값(invoice_to_bill_jump.md §6.2 ②).
 *  `OppAccSeq`는 §6.3 판정에 따라 여기 없다(caller-required, 지어내지 않음). `BillDate`/`SMBillType`/
 *  `EvidSeq`도 상수가 아니라(오늘일자·서버 조회 파생) 여기 없다 — `applyBillDraftDefaults`/
 *  `resolveBillTypeAndEvid`가 각각 별도 처리한다. */
export const BILL_HEADER_CONSTANT_DEFAULTS = Object.freeze({
  UMBillKind: 8027001, // COMBO_FIRST(_TDAUMinor 그룹8027 MinorSort 최솟값) — §6.2 #3
  Gwon: '', // 컨트롤 DefaultValue='' — §6.2 #4
  Ho: '', // 상동 — §6.2 #5
  FundArrangeDate: '', // 컨트롤 DefaultValue='' + Check 가드 공란시 미발화 확인 — §6.2 #6
  PrnReqDate: '', // 컨트롤 DefaultValue='' — §6.2 #7
  SMBilling: 8027002, // 컨트롤 optOption 리터럴 상수 — §6.2 #8
  IsPrint: '0', // Init 미대입 + 실측 94.5% — §6.2 #9
  IsDate: '1', // Init 명시대입 chkIsDate.Value='1' — §6.2 #10
  IsCust: '1', // Init 명시대입 chkIsCust.Value='1' — §6.2 #11
  AccSeq: 0, // 전용 컨트롤 부재 + Save ISNULL(...,0) + 실측 100% — §6.2 #13
  VatAccSeq: 47, // 실측 100% 단일값(콤보 COMBO_FIRST 결과) — §6.2 #14
});

/** 라인 미공급 2필드 상수 기본값 — §6.2 #17 `KorPrice`. `BillPrtDate`는 상수가 아니라 header.BillDate
 *  파생(§6.2 #16, m36 DateChange Lua)이라 `applyBillDraftDefaults`가 별도 처리한다. */
export const BILL_ITEM_CONSTANT_DEFAULTS = Object.freeze({ KorPrice: 0 });

/** 서버 오늘(YYYYMMDD, 로컬) — `datBillDate.DefaultValue='YMD'`(§6.2 #1) 재현. `recordsToRows`의
 *  Date→YYYYMMDD 변환과 동일 서식(로컬 getFullYear/getMonth/getDate 조합, UTC 아님). */
function _today8() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * [Phase 4 Task 3] Task 2 Bill 초안({header,items})에 §6.2 파생확정(②) 필드를 채워 넣는다. 순수함수 —
 * DB 접근 없음(SMBillType/EvidSeq는 서버 조회가 필요해 여기 없다 — `resolveBillTypeAndEvid` 참조).
 * 이미 값이 있는 필드(caller가 명시 공급)는 덮어쓰지 않는다 — null/undefined일 때만 기본값을 채운다.
 * `OppAccSeq`는 절대 채우지 않는다(§6.3, caller-required — 여기서 지어내면 회계 오류를 조용히 만든다).
 * @param {object} header Task2 Bill 초안 헤더(BILL_HEADER_MISSING_KEYS가 전부 null인 상태 가정)
 * @param {object[]} items Task2 Bill 초안 라인(BILL_ITEM_MISSING_KEYS가 전부 null인 상태 가정)
 * @param {{billDate?: string}} [opts] billDate 미지정 시 서버 오늘(YYYYMMDD)
 * @returns {{header: object, items: object[]}} 새 객체(입력 변형 없음)
 */
export function applyBillDraftDefaults(header, items, opts) {
  const src = header ?? {};
  const billDate = src.BillDate ?? opts?.billDate ?? _today8();
  const outHeader = { ...src, BillDate: billDate };
  for (const [key, val] of Object.entries(BILL_HEADER_CONSTANT_DEFAULTS)) {
    if (outHeader[key] === null || outHeader[key] === undefined) outHeader[key] = val;
  }
  const outItems = (items ?? []).map((it) => {
    const out = { ...it };
    if (out.BillPrtDate === null || out.BillPrtDate === undefined) out.BillPrtDate = billDate; // §6.2 #16
    for (const [key, val] of Object.entries(BILL_ITEM_CONSTANT_DEFAULTS)) {
      if (out[key] === null || out[key] === undefined) out[key] = val;
    }
    return out;
  });
  return { header: outHeader, items: outItems };
}

/**
 * [Phase 4 Task 3] svc 4517("데이터-영업컨트롤정보가져오기") m3/m2 실제 EXEC — 데스크톱 Lua
 * `fnSLGetExpKindBillType`/`fnSLGetBillTypeEvid`가 호출하는 SP를 그대로 재현한다(§6.1/§6.2 #2/#12,
 * READ-ONLY 재현 완료: `SMExpKind=8009001` → `SMBillType=8026001` → `EvidSeq=84`). Check/Save
 * 20스텝과 별개 트랜잭션(순수 조회, 실패해도 롤백 대상 아님 — 호출자가 결과를 검증한다).
 * @param {import('mssql').ConnectionPool|import('mssql').Transaction} poolOrTx
 * @param {number} smExpKind
 * @returns {Promise<{smBillType: number, evidSeq: number}>}
 * @throws {Error} 두 SP 중 하나라도 유효한 코드를 못 돌려주면(추측 대신 실패)
 */
export async function resolveBillTypeAndEvid(poolOrTx, smExpKind) {
  const expKindReq = new sql.Request(poolOrTx);
  expKindReq.input('xmlDocument', sql.NVarChar(sql.MAX), buildMultiBlockWriteEnvelope({
    DataBlock1: [{ WorkingTag: 'A', SMExpKind: smExpKind }],
  }));
  expKindReq.input('xmlFlags', sql.Int, 2);
  expKindReq.input('ServiceSeq', sql.Int, 4517);
  expKindReq.input('WorkingTag', sql.NVarChar(10), '');
  expKindReq.input('CompanySeq', sql.Int, 1);
  expKindReq.input('LanguageSeq', sql.Int, 1);
  expKindReq.input('UserSeq', sql.Int, 0);
  expKindReq.input('PgmSeq', sql.Int, BILL_PGM_SEQ);
  const expKindResult = await expKindReq.execute('_SSLGetExpKindBillType');
  const smBillType = Number(expKindResult.recordset?.[0]?.UMBillType);
  if (!Number.isInteger(smBillType) || smBillType <= 0) {
    throw new Error(`resolveBillTypeAndEvid: _SSLGetExpKindBillType이 유효한 SMBillType을 반환하지 않음 (SMExpKind=${smExpKind})`);
  }

  const evidReq = new sql.Request(poolOrTx);
  evidReq.input('xmlDocument', sql.NVarChar(sql.MAX), buildMultiBlockWriteEnvelope({
    DataBlock1: [{ WorkingTag: 'A', UMBillType: smBillType }],
  }));
  evidReq.input('xmlFlags', sql.Int, 2);
  evidReq.input('ServiceSeq', sql.Int, 4517);
  evidReq.input('WorkingTag', sql.NVarChar(10), '');
  evidReq.input('CompanySeq', sql.Int, 1);
  evidReq.input('LanguageSeq', sql.Int, 1);
  evidReq.input('UserSeq', sql.Int, 0);
  evidReq.input('PgmSeq', sql.Int, BILL_PGM_SEQ);
  const evidResult = await evidReq.execute('_SSLGetBillTypeEvid');
  const evidSeq = Number(evidResult.recordset?.[0]?.EvidSeq);
  if (!Number.isInteger(evidSeq) || evidSeq <= 0) {
    throw new Error(`resolveBillTypeAndEvid: _SSLGetBillTypeEvid가 유효한 EvidSeq를 반환하지 않음 (SMBillType=${smBillType})`);
  }
  return { smBillType, evidSeq };
}

/**
 * m3(Save) 20스텝 정의 — P0 §2 표 그대로(ord1,3,4,5,6,7,9,10,12,14,15,16,17,18,19,20,21,22,24,25).
 * `block`은 각 SP의 `EXEC dbo._SCAOpenXmlToTemp(...,'DataBlockN',...)` 원문 grep(2026-07-26)으로
 * 20개 전부 확인 — Bill 자신(Check/Save)만 `DataBlock3`을 쓰고 나머지는 전부 `DataBlock1`/`DataBlock2`
 * (Sales/CloseItem류는 `DataBlock2`, 그 외 헤더성 SP는 전부 `DataBlock1`).
 */
export const BILL_SAVE_STEPS = [
  { sp: '_SCOMGetCloseTypeQuery', serviceSeq: CLOSE_TYPE_SERVICE_SEQ, block: 'DataBlock1' }, // ord1 (4960)
  { sp: '_SCOMCloseCheck', serviceSeq: CLOSE_CHECK_SERVICE_SEQ, block: 'DataBlock1' }, // ord3 (2639)
  { sp: '_SCOMCloseItemCheck', serviceSeq: CLOSE_CHECK_SERVICE_SEQ, block: 'DataBlock2' }, // ord4 (2639)
  { sp: '_SSLDeleteSalesSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord5 (4784)
  { sp: '_SSLDeleteBillSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord6 (4784)
  { sp: '_SSLSalesCheck', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock1' }, // ord7 (2629)
  { sp: '_SSLSalesItemCheck', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock2' }, // ord9 (2629)
  { sp: '_SSLBillCheck', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock1' }, // ord10 (2637)
  { sp: '_SSLBillItemCheck', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock3' }, // ord12 (2637)
  { sp: '_SSLSalesBillRelationCheck', serviceSeq: BILL_RELATION_SERVICE_SEQ, block: 'DataBlock1' }, // ord14 (3048)
  { sp: '_SSLSalesSave', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock1' }, // ord15 (2629)
  { sp: '_SSLSalesItemSave', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock2' }, // ord16 (2629)
  { sp: '_SCOMSourceDailySave', serviceSeq: SOURCE_DAILY_SERVICE_SEQ, block: 'DataBlock1' }, // ord17 (3181)
  { sp: '_SSLSetItemSalesAppSave', serviceSeq: BILL_SET_ITEM_SERVICE_SEQ, block: 'DataBlock1' }, // ord18 (3151)
  { sp: '_SSLCreateSalesSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord19 (4784)
  { sp: '_SSLBillSave', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock1' }, // ord20 (2637)
  { sp: '_SSLBillItemSave', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock3' }, // ord21 (2637)
  { sp: '_SSLSalesBillRelationSave', serviceSeq: BILL_RELATION_SERVICE_SEQ, block: 'DataBlock1' }, // ord22 (3048)
  { sp: '_SLGInOutDailyBatch', serviceSeq: IN_OUT_DAILY_BATCH_SERVICE_SEQ, block: 'DataBlock1' }, // ord24 (2619)
  { sp: '_SSLCreateBillSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord25 (4784)
];

/** m3 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 20종) */
export const BILL_SAVE_SP_WHITELIST = new Set(BILL_SAVE_STEPS.map((s) => s.sp));

/** 0행 echo가 정상(마지막 스텝이 아니어도 throw하지 않는) 스텝 — 부수 집계/보조 SP로, `_runChain`의
 *  "0행=throw" 가드를 그대로 적용하면 정상 no-op 경로(신규생성 시 삭제할 기존 집계 없음 등)가 오탐된다. */
const BILL_ALLOW_EMPTY_STEPS = new Set([
  '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SCOMCloseItemCheck',
  '_SSLDeleteSalesSum', '_SSLDeleteBillSum', '_SCOMSourceDailySave',
  '_SSLSetItemSalesAppSave', '_SSLCreateSalesSum', '_SLGInOutDailyBatch', '_SSLCreateBillSum',
]);

/**
 * m3 스텝별 fresh 봉투 빌더(순수함수) — sp명과 ctx를 받아 그 스텝의 block에 실을 행 배열을 반환한다.
 * DB/네트워크 접촉 없음. 채번 전(ord10 이전) `ctx.billSeq`/`ctx.salesSeq`는 0, 채번 후에는 브리지된 값.
 * @param {string} sp BILL_SAVE_STEPS 원소의 SP명
 * @param {object} ctx { header, items, billSeq, salesSeq, sourceLinks }
 * @returns {object[]} 행 배열(0행이면 호출자가 BILL_ALLOW_EMPTY_STEPS 판단대로 스킵/진행)
 */
export function buildBillSaveStepRows(sp, ctx) {
  const { header, items, billSeq, salesSeq, sourceLinks } = ctx ?? {};
  const h = header ?? {};
  const rows = items ?? [];
  switch (sp) {
    case '_SCOMGetCloseTypeQuery':
      return [{ WorkingTag: 'A', BizUnit: h.BizUnit, DeptSeq: h.DeptSeq }];
    case '_SCOMCloseCheck':
      // bare self-identity(§ 상단 JSDoc) — invoice create ord4(`buildInvoiceCloseCheckRows`)와 동형.
      return [{
        WorkingTag: 'A',
        ServiceSeq: BILL_KWF_SELF_SERVICE_SEQ,
        MethodSeq: BILL_KWF_SELF_METHOD_SEQ,
        Date: h.BillDate,
        DateYM: typeof h.BillDate === 'string' ? h.BillDate.slice(0, 6) : undefined,
        BizUnit: h.BizUnit,
        DeptSeq: h.DeptSeq,
      }];
    case '_SCOMCloseItemCheck': {
      // 품목별 마감체크(DELVCFM ord2 `_SCOMCloseItemCheck`와 동일 SP) — item.ItemSeq가 있는 라인만
      // distinct로 실는다. Bill 초안(payload.items)은 ItemSeq를 담지 않으므로(§ 상단 정직성 명시)
      // 확장 payload가 없으면 0행 → BILL_ALLOW_EMPTY_STEPS로 스킵된다(추측 없음).
      const seen = new Set();
      const out = [];
      for (const it of rows) {
        const itemSeq = Number(it?.ItemSeq);
        if (!Number.isInteger(itemSeq) || itemSeq <= 0) continue;
        if (seen.has(itemSeq)) continue;
        seen.add(itemSeq);
        out.push({
          WorkingTag: 'A',
          ItemSeq: itemSeq,
          Date: h.BillDate,
          DateYM: typeof h.BillDate === 'string' ? h.BillDate.slice(0, 6) : undefined,
          BizUnit: h.BizUnit,
          DeptSeq: h.DeptSeq,
          ServiceSeq: BILL_KWF_SELF_SERVICE_SEQ,
          MethodSeq: BILL_KWF_SELF_METHOD_SEQ,
        });
      }
      return out;
    }
    case '_SSLDeleteSalesSum':
      return salesSeq > 0 ? [{ WorkingTag: 'A', SalesSeq: salesSeq }] : []; // 신규생성=삭제대상 없음
    case '_SSLDeleteBillSum':
      return billSeq > 0 ? [{ WorkingTag: 'A', BillSeq: billSeq }] : [];
    case '_SSLSalesCheck':
      return [{
        WorkingTag: 'A',
        SalesSeq: salesSeq || 0,
        BizUnit: h.BizUnit,
        SMExpKind: h.SMExpKind,
        SalesDate: h.BillDate, // Sales 전용 원천 미확인 — Bill과 동일 거래일 가정(§ 상단 정직성 명시)
        DeptSeq: h.DeptSeq,
        EmpSeq: h.EmpSeq,
        CustSeq: h.CustSeq,
        CurrSeq: h.CurrSeq,
        ExRate: h.ExRate,
      }];
    case '_SSLSalesItemCheck':
      return rows.map((it, i) => ({
        WorkingTag: 'A',
        SalesSeq: salesSeq || 0,
        SalesSerl: 0,
        IDX_NO: i + 1,
        ItemSeq: it.ItemSeq, // Bill 초안엔 없음(위 정직성 명시) — 확장 payload 필요, 없으면 Check가 Status≠0
        UnitSeq: it.UnitSeq,
        ItemPrice: it.ItemPrice,
        CustPrice: it.CustPrice,
        Qty: it.Qty,
        CurAmt: it.CurAmt,
        CurVAT: it.CurVAT,
        DomAmt: it.DomAmt,
        DomVAT: it.DomVAT,
        STDUnitSeq: it.STDUnitSeq,
        STDQty: it.STDQty,
        WHSeq: it.WHSeq,
        Remark: it.Remark,
        LotNo: it.LotNo,
        SerialNo: it.SerialNo,
        MngSalesSerl: it.MngSalesSerl ?? 0,
        IsSetItem: it.IsSetItem ?? '0',
        DeptSeq: it.DeptSeq ?? h.DeptSeq,
        EmpSeq: it.EmpSeq ?? h.EmpSeq,
        CustSeq: it.CustSeq ?? h.CustSeq,
      }));
    case '_SSLBillCheck':
      return [{
        WorkingTag: 'A',
        BillSeq: billSeq || 0,
        BizUnit: h.BizUnit,
        SMExpKind: h.SMExpKind,
        BillDate: h.BillDate,
        SMBillType: h.SMBillType,
        UMBillKind: h.UMBillKind,
        DeptSeq: h.DeptSeq,
        EmpSeq: h.EmpSeq,
        CustSeq: h.CustSeq,
        CurrSeq: h.CurrSeq,
        ExRate: h.ExRate,
        Gwon: h.Gwon,
        Ho: h.Ho,
        FundArrangeDate: h.FundArrangeDate,
        PrnReqDate: h.PrnReqDate,
        SMBilling: h.SMBilling,
        IsPrint: h.IsPrint,
        IsDate: h.IsDate,
        IsCust: h.IsCust,
        EvidSeq: h.EvidSeq,
        Remark: h.Remark,
        AccSeq: h.AccSeq,
        VatAccSeq: h.VatAccSeq,
        OppAccSeq: h.OppAccSeq,
      }];
    case '_SSLBillItemCheck':
      return rows.map((it, i) => ({
        WorkingTag: 'A',
        BillSeq: billSeq || 0,
        BillSerl: 0,
        IDX_NO: i + 1,
        BillPrtDate: it.BillPrtDate,
        Qty: it.Qty,
        Price: it.Price,
        CurAmt: it.CurAmt,
        CurVAT: it.CurVAT,
        KorPrice: it.KorPrice,
        DomAmt: it.DomAmt,
        DomVAT: it.DomVAT,
        Remark: it.Remark,
      }));
    case '_SSLSalesBillRelationCheck':
    case '_SSLSalesBillRelationSave':
      return rows.map((it, i) => ({
        WorkingTag: 'A',
        BillSeq: billSeq || 0,
        SalesSeq: salesSeq || 0,
        SalesSerl: it._salesSerl ?? 0, // 브리지 승계값(executor가 채워 넣음, ctx.items에 사이드카)
        CurAmt: it.CurAmt,
        CurVAT: it.CurVAT,
        DomAmt: it.DomAmt,
        DomVAT: it.DomVAT,
        IsSlip: '0',
        IDX_NO: i + 1,
      }));
    case '_SSLSalesSave':
      return [{
        WorkingTag: 'A',
        SalesSeq: salesSeq || 0,
        BizUnit: h.BizUnit,
        SMExpKind: h.SMExpKind,
        SalesDate: h.BillDate,
        DeptSeq: h.DeptSeq,
        EmpSeq: h.EmpSeq,
        CustSeq: h.CustSeq,
        CurrSeq: h.CurrSeq,
        ExRate: h.ExRate,
        OppAccSeq: h.OppAccSeq,
      }];
    case '_SSLSalesItemSave':
      return rows.map((it, i) => ({
        WorkingTag: 'A',
        SalesSeq: salesSeq || 0,
        SalesSerl: it._salesSerl ?? 0,
        IDX_NO: i + 1,
        ItemSeq: it.ItemSeq,
        UnitSeq: it.UnitSeq,
        ItemPrice: it.ItemPrice,
        CustPrice: it.CustPrice,
        Qty: it.Qty,
        CurAmt: it.CurAmt,
        CurVAT: it.CurVAT,
        DomAmt: it.DomAmt,
        DomVAT: it.DomVAT,
        STDUnitSeq: it.STDUnitSeq,
        STDQty: it.STDQty,
        WHSeq: it.WHSeq,
        Remark: it.Remark,
        LotNo: it.LotNo,
        SerialNo: it.SerialNo,
        MngSalesSerl: it.MngSalesSerl ?? 0,
        IsSetItem: it.IsSetItem ?? '0',
        DeptSeq: it.DeptSeq ?? h.DeptSeq,
        EmpSeq: it.EmpSeq ?? h.EmpSeq,
        CustSeq: it.CustSeq ?? h.CustSeq,
      }));
    case '_SCOMSourceDailySave': {
      // ord17 — invoice_to_bill_jump.md §1.3 evidence③ 확정: FromTableSeq=18(_TSLInvoiceItem)/
      // ToTableSeq=20(_TSLSalesItem). sourceLinks 미지정 시 0행(BLANK 가드로 executor가 스킵).
      if (!sourceLinks || sourceLinks.length === 0) return [];
      return sourceLinks.map((link, i) => ({
        WorkingTag: 'A',
        FromTableSeq: 18,
        FromSeq: link.invoiceSeq,
        FromSerl: link.invoiceSerl ?? 0,
        FromSubSerl: 0,
        ToTableSeq: 20,
        ToSeq: salesSeq || 0,
        ToSerl: rows[i]?._salesSerl ?? 0,
        ToSubSerl: 0,
        FromQty: link.qty ?? 0,
        FromSTDQty: link.stdQty ?? 0,
        FromAmt: 0,
        FromVAT: 0,
        ToQty: link.qty ?? 0,
        ToSTDQty: link.stdQty ?? 0,
        PrevFromTableSeq: 0,
      }));
    }
    case '_SSLSetItemSalesAppSave':
      return salesSeq > 0 ? [{ WorkingTag: 'A', SalesSeq: salesSeq }] : [];
    case '_SSLCreateSalesSum':
      return salesSeq > 0 ? [{ WorkingTag: 'A', SalesSeq: salesSeq }] : [];
    case '_SSLBillSave':
      return buildBillSaveStepRows('_SSLBillCheck', ctx); // 동일 헤더 계약(Save는 채번값 echo만 추가)
    case '_SSLBillItemSave':
      return rows.map((it, i) => ({
        WorkingTag: 'A',
        BillSeq: billSeq || 0,
        BillSerl: it._billSerl ?? 0,
        IDX_NO: i + 1,
        BillPrtDate: it.BillPrtDate,
        Qty: it.Qty,
        Price: it.Price,
        CurAmt: it.CurAmt,
        CurVAT: it.CurVAT,
        KorPrice: it.KorPrice,
        DomAmt: it.DomAmt,
        DomVAT: it.DomVAT,
        Remark: it.Remark,
      }));
    case '_SLGInOutDailyBatch':
      // InOutType=20 확정(BILL_INOUT_TYPE JSDoc 참조, Task 6/6b 실측) — 방어적으로 null 폴백(스킵)은
      // 유지한다(값이 다시 미정 상태로 되돌아갈 일은 없으나, 상수 변경만으로 안전하게 재-스킵 가능하도록).
      return BILL_INOUT_TYPE == null ? [] : [{ WorkingTag: 'A', InOutSeq: salesSeq || 0, InOutType: BILL_INOUT_TYPE }];
    case '_SSLCreateBillSum':
      return billSeq > 0 ? [{ WorkingTag: 'A', BillSeq: billSeq }] : [];
    default:
      throw new Error(`buildBillSaveStepRows: 미등록 스텝 SP(${sp}) — Bill 저장 체인 전용 함수`);
  }
}

/** 0-불가(실제 코드값 필요) — 미공급/0/비정수면 회계상 무의미한 고아 라인이 조용히 저장된다(위 정정
 *  주석 근거). Bill 초안 확장 payload가 이 5종을 실어야 한다. */
const SALES_ITEM_REQUIRED_CODE_FIELDS = ['ItemSeq', 'UnitSeq', 'STDUnitSeq', 'WHSeq'];

/**
 * [Phase 4 Task 3 리뷰반영 — Critical 수정 1] Sales 라인 필수필드 앱 레이어 가드. `execBillSaveChain`이
 * 트랜잭션을 열기 전에 호출한다(순수함수, DB 미접촉).
 *
 * 재확인 사실(.206 `_SSLSalesItemCheck`/`_SSLSalesItemSave` sp_helptext 재조회, 2026-07-26):
 *  - Check의 "필수데이터체크"는 `SalesSeq IS NULL`만 검사한다(WHSeq/ItemSeq는 대상 아님). "체크1"
 *    창고 가드도 `ISNULL(WHSeq,0)<>0` 게이트라 WHSeq 미공급이면 미발화.
 *  - Save INSERT는 전 컬럼 `ISNULL(...,0)`/`ISNULL(...,'')` 래핑이라 미공급 필드가 조용히 0/''으로
 *    커밋된다(Status≠0 없음, `@@ERROR`도 0).
 *  → "SP 가드에 위임" 전제가 틀렸으므로 앱 레이어에서 직접 막는다.
 *
 * `_TSLSalesItem` NOT NULL(기본값 없음) 25열 중 Task2 Bill 초안에 없는 9종(ItemSeq/UnitSeq/STDUnitSeq/
 * STDQty/WHSeq/LotNo/SerialNo/MngSalesSerl/IsSetItem)을 실측(.206 sys.columns + 최근 500행 분포,
 * 2026-07-26)으로 3분류했다:
 *  1) **0-불가**(ItemSeq/UnitSeq/STDUnitSeq/WHSeq) — 최근 500행 zero-rate 0/500(0%), 코드 성격상
 *     0은 "해당 코드 없음"과 동치라 무조건 throw.
 *  2) **STDQty** — 별도 취급(0-불가는 같으나 정수가 아닌 decimal 수량이라 부호/유한성만 확인).
 *  3) **빈 문자열 허용**(LotNo/SerialNo) — 최근 500행 blank-rate 53.8%/100%로 공란이 실사용상 정상
 *     (로트/시리얼 미관리 품목 다수) — 타입만 확인하고 값은 요구하지 않는다.
 *  4) **가드 불필요**(MngSalesSerl/IsSetItem) — 실측 100%가 SP/코드 기본값(0/공백)과 일치하고
 *     `buildBillSaveStepRows`가 이미 `?? 0`/`?? '0'` 폴백을 적용한다(IsSetItem은 Save가 입력을 아예
 *     무시하고 항상 빈 문자열로 저장 — 확인값을 보내도 반영되지 않는다).
 *
 * @param {object[]} items payload.items(Bill 초안 확장 — 위 5+1종을 보유해야 함)
 * @throws {Error} 0-불가 필드 중 하나라도 누락/무효면 라인 인덱스+필드명을 명시해 throw
 */
export function assertSalesItemLineFields(items) {
  const rows = items ?? [];
  for (let i = 0; i < rows.length; i++) {
    const it = rows[i] ?? {};
    for (const key of SALES_ITEM_REQUIRED_CODE_FIELDS) {
      const v = Number(it[key]);
      if (!Number.isInteger(v) || v <= 0) {
        throw new Error(
          `execBillSaveChain: items[${i}].${key}가 유효한 코드값이 아닙니다(${JSON.stringify(it[key])}) — `
          + '_SSLSalesItemCheck는 이 필드를 검사하지 않고 _SSLSalesItemSave는 ISNULL(...,0)으로 조용히 0을 '
          + '저장하므로(리뷰 확정, .206 sp_helptext 재조회) 앱 레이어에서 막습니다.',
        );
      }
    }
    const stdQty = Number(it.STDQty);
    if (!Number.isFinite(stdQty) || stdQty === 0) {
      throw new Error(
        `execBillSaveChain: items[${i}].STDQty가 유효한 수량이 아닙니다(${JSON.stringify(it.STDQty)}) — `
        + '0/미공급 라인은 저장하지 않습니다(위와 동일 근거).',
      );
    }
    for (const key of ['LotNo', 'SerialNo']) {
      const v = it[key];
      if (v !== undefined && v !== null && typeof v !== 'string') {
        throw new Error(
          `execBillSaveChain: items[${i}].${key}는 문자열이어야 합니다(빈 문자열 허용, 받은 값: ${JSON.stringify(v)})`,
        );
      }
    }
  }
}

/**
 * [Phase 4 Task 3 리뷰반영 — 잠재 Critical 수정 2] 기존 Sales/Bill 중복생성 가드. `execBillSaveChain`이
 * 트랜잭션을 열기 전에 호출한다.
 *
 * 데스크톱 3569 Lua m23(JumpIn, ex1) 원문(.206 재조회, 2026-07-26):
 *   `if (fltSalesSeq.Text=='0' or '') and (fltBillSeq.Text=='0' or '') then ... GoTo('INV') -- 신규
 *    else RunPgmMethod('Query') GoTo('END') end -- 기존 건 열기`
 * 즉 데스크톱은 점프 시점에 `fltSalesSeq`/`fltBillSeq`(m6 `_SSLInvoiceJumpQuery`가 `_TCOMSourceDaily`
 * 18→20 서브쿼리로 채워 돌려주는 값, invoice_to_bill_jump.md §1.3)가 이미 채워져 있으면(=이 InvoiceSeq에
 * 대해 Bill/Sales가 이미 존재) 새로 만들지 않고 기존 건을 불러온다. `execBillSaveChain`은 이 재사용
 * 판별을 재현하지 않고 항상 `salesSeq=0`(신규)에서 시작한다.
 *
 * 코드 감사 결과(ksXmlWrite.mjs 전체 재확인): `INVOICE_CREATE_STEPS`(13스텝)·`SL_INVOICE_DELVCFM_STEPS`
 * (7스텝) 어느 쪽에도 `_SSLSalesSave`/`_SSLSalesItemSave`가 없다 — 명세서 저장/출고확정 체인은 `_TSLSales`를
 * 만들지 않는다(오직 이 Bill 저장 체인의 ord15/ord16만 만든다). 운영 실데이터(.206, 최근 출고확정
 * 명세서 200건 표본, 2026-07-26)도 이와 정합: `_TCOMSourceDaily`(18→20)를 실제 `_TSLSales`(살아있는
 * 레코드)와 JOIN하면 108/200건이 링크를 갖고, 그 108건 전부(108/108=100%)가 `_TSLSalesBillRelation`을
 * 통해 실제 `_TSLBill`에도 연결돼 있다 — "Sales는 있는데 Bill이 없는" 살아있는 사례는 0건(순수
 * SourceDaily만 보면 5건이 나오지만 전부 `_TSLSales`/`_TSLSalesItem` 실체가 0행인 링크 — 실체는
 * 삭제됐지만 **⚠정정(Task 6b, slpp4-task6b-report.md §실험1 보조근거)**: 존재 여부가 아니라
 * `SUM(ADD_DEL)`을 실측하면 이 5건(재조회 시 458/458 wider 표본) 전부 **0**(완전 역전됨) — 데스크톱
 * 실제 삭제 흐름은 `_SCOMSourceDailySave`를 WorkingTag='D'로 정상 호출해 역전까지 마친다. "SourceDaily
 * 역전이 안 남은 잔재"였다는 원래 서술은 존재-기준 오분류였다 — `execBillDeleteChain`은 이제(Task 6b)
 * 동일하게 역전하므로 이 갭은 해소됐다).
 *
 * 판정: **duplication 위험은 "Sales가 Bill보다 먼저 생긴다"가 아니라 "같은 InvoiceSeq에 이미
 * 완결된 Bill이 있는데 이 체인을 다시 호출하면(재시도/이중 디스패치) 신규 SalesSeq/BillSeq 쌍을
 * 또 만든다"는 재진입(idempotency) 문제다** — desktop은 JumpIn에서 이를 막는데 이 웹 실행기는 막지
 * 않는다. `opts.sourceLinks`(ord17 입력, invoiceSeq 보유)로 대상 InvoiceSeq를 이미 알고 있으므로,
 * 트랜잭션을 열기 전 동일한 18→20 SourceDaily→살아있는 `_TSLSales` JOIN 조회로 기존 연결을 확인해
 * 있으면 throw한다(지어낸 SalesSeq를 주입하지 않고 fail-loud로 막는다 — golden-principles #10/#12).
 * `opts.sourceLinks` 미지정 시(InvoiceSeq를 모름) 확인 자체가 불가능하므로 스킵한다(BLANK 가드와 동형,
 * 이 한계는 알려진 채로 문서화한다 — invoice_to_bill_jump.md §7).
 *
 * @param {import('mssql').ConnectionPool} pool
 * @param {Array<{invoiceSeq:number}>|undefined} sourceLinks
 * @throws {Error} 이미 살아있는 SalesSeq/BillSeq 연결이 있으면
 */
async function _assertNoExistingSalesLink(pool, sourceLinks) {
  const invoiceSeqs = [...new Set(
    (sourceLinks ?? [])
      .map((l) => Number(l?.invoiceSeq))
      .filter((n) => Number.isInteger(n) && n > 0),
  )];
  if (invoiceSeqs.length === 0) return; // InvoiceSeq를 모르면 확인 불가 — 스킵(문서화된 한계)

  const req = pool.request();
  const placeholders = invoiceSeqs.map((seq, i) => {
    const name = `invSeq${i}`;
    req.input(name, sql.Int, seq);
    return `@${name}`;
  });
  const result = await req.query(`
    SELECT DISTINCT SD.FromSeq AS InvoiceSeq, SD.ToSeq AS SalesSeq
      FROM _TCOMSourceDaily SD WITH (NOLOCK)
      JOIN _TSLSales S WITH (NOLOCK) ON S.CompanySeq = SD.CompanySeq AND S.SalesSeq = SD.ToSeq
     WHERE SD.CompanySeq = 1 AND SD.FromTableSeq = 18 AND SD.ToTableSeq = 20
       AND SD.FromSeq IN (${placeholders.join(',')})`);
  const hit = result.recordset?.[0];
  if (hit) {
    throw new Error(
      `execBillSaveChain: InvoiceSeq=${hit.InvoiceSeq}는 이미 SalesSeq=${hit.SalesSeq}에 연결돼 있습니다 — `
      + '데스크톱 3569 JumpIn(m23)이 이 경우 신규생성 대신 기존 건을 여는 것과 동일한 이유로(재사용 경로 '
      + '미구현, invoice_to_bill_jump.md §7 리뷰), 중복 매출/계산서 생성을 막기 위해 저장을 중단합니다.',
    );
  }
}

/**
 * 3569 세금계산서 저장 실행기 — svc 2653/m4(BILL_KWF_SELF_*) m3(Save) 20스텝 재현(P0 §2).
 * payload = Task2 `queryBillDraft`/`mapInvoiceToBillDraft` 출력({header,items}, `applyBillDraftDefaults`
 * + `resolveBillTypeAndEvid`로 §6.2 파생값이 채워진 상태를 기대) — `OppAccSeq`는 caller-required(§6.3,
 * null/미양수면 트랜잭션을 열기 전에 throw).
 *
 * 채번 브리지(P0 §3, ord7/ord10이 `_SCOMCreateNo`/`_SCOMCreateSeq`로 선채번 후 `SELECT * FROM #Temp`
 * 전열 echo): `_SSLSalesCheck`→`SalesSeq`, `_SSLBillCheck`→`BillSeq`/`BillNo`. 라인 채번(`_SSLSalesItemCheck`
 * →`SalesSerl`, `_SSLBillItemCheck`→`BillSerl`)은 invoice create 체인의 `IDX_NO` 매칭 브리지와 동형
 * (`@Max<Serl> + IDX_NO` 채번식 확인, sp_helptext 재조회) — echo를 `IDX_NO`로 대응시켜 `items[i]._salesSerl`
 * /`items[i]._billSerl` 사이드카에 싣는다(WRITE_ITEM_KEYS류 공개 계약을 건드리지 않는 내부 전용 필드).
 *
 * 단일 tx. 어느 스텝이든 `Status≠0` → rollback + `{ok:false, rows}`. 0행 echo는 `BILL_ALLOW_EMPTY_STEPS`
 * 스텝만 정상 처리(스킵), 그 외 스텝은 채번/데이터 무결성 가드로 throw(→ 바깥 catch가 rollback).
 * @param {import('mssql').ConnectionPool} pool
 * @param {{header:object, items:object[]}} payload
 * @param {number} userSeq
 * @param {{sourceLinks?: Array<{invoiceSeq:number, invoiceSerl?:number, qty?:number, stdQty?:number}>}} [opts]
 *   ord17 SourceDaily 링크(§1.3) — 미지정 시 ord17 스킵.
 * @returns {Promise<{ok:true, rows:object[], billSeq:number, billNo:string, salesSeq:number}|{ok:false, rows:object[]}>}
 */
export async function execBillSaveChain(pool, payload, userSeq, opts) {
  if (!isPartsAutoBillWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_BILL).');
  }
  const { header, items } = payload ?? {};
  const h = header ?? {};
  const oppAccSeq = Number(h.OppAccSeq);
  if (!Number.isInteger(oppAccSeq) || oppAccSeq <= 0) {
    // §6.3 — OppAccSeq는 caller-required. 0/미공급을 서버가 조용히 채우면 회계 오류를 만든다(지어내지 않는다).
    throw new Error(
      `execBillSaveChain: header.OppAccSeq가 유효한 계정코드가 아닙니다(${JSON.stringify(h.OppAccSeq)}) — `
      + '상대계정은 파생규칙이 확정되지 않아(invoice_to_bill_jump.md §6.2 #15/§6.3) caller가 명시 공급해야 합니다',
    );
  }
  // [리뷰반영 Critical 1] Sales 라인 필수필드 앱 레이어 가드 — 트랜잭션 열기 전(assertSalesItemLineFields 참조).
  assertSalesItemLineFields(items);
  // [리뷰반영 잠재 Critical 2] 기존 Sales/Bill 중복생성 가드 — 트랜잭션 열기 전(_assertNoExistingSalesLink 참조).
  await _assertNoExistingSalesLink(pool, opts?.sourceLinks);

  let itemRows = (items ?? []).map((it, i) => ({ ...it, IDX_NO: i + 1 }));
  let billSeq = 0;
  let billNo = null;
  let salesSeq = 0;

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const step of BILL_SAVE_STEPS) {
      if (!BILL_SAVE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const rows = buildBillSaveStepRows(step.sp, {
        header: h, items: itemRows, billSeq, salesSeq, sourceLinks: opts?.sourceLinks,
      });
      if (rows.length === 0) {
        if (!BILL_ALLOW_EMPTY_STEPS.has(step.sp)) {
          throw new Error(`쓰기 체인 이상: ${step.sp} 입력 0행(허용되지 않는 스텝) — 롤백`);
        }
        console.log(`[sl-bill-write] save/${step.sp} skipped (입력 0행 — 정상 no-op)`);
        continue;
      }
      const xml = `<ROOT>${rows.map((row, i) => _serializeRow(step.block, row, i)).join('')}</ROOT>`;
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, BILL_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[sl-bill-write] save/${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[sl-bill-write] save/${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }

      if (step.sp === '_SSLSalesCheck') {
        const echo = recordsToRows(records);
        const seq = Number(echo[0]?.SalesSeq);
        if (!Number.isInteger(seq) || seq <= 0) {
          throw new Error(`매출 채번 실패: _SSLSalesCheck echo의 SalesSeq가 양의 정수가 아님(${JSON.stringify(echo[0]?.SalesSeq)}) — 롤백`);
        }
        salesSeq = seq;
      } else if (step.sp === '_SSLSalesItemCheck') {
        const echo = recordsToRows(records);
        const echoByIdxNo = new Map(echo.map((e) => [Number(e.IDX_NO), e]));
        itemRows = itemRows.map((it, i) => {
          const matched = echoByIdxNo.get(i + 1);
          const serl = Number(matched?.SalesSerl);
          if (!matched || !Number.isInteger(serl) || serl <= 0) {
            throw new Error(`쓰기 체인 이상: _SSLSalesItemCheck echo 매칭 실패(IDX_NO=${i + 1}) — 롤백`);
          }
          return { ...it, _salesSerl: serl };
        });
      } else if (step.sp === '_SSLBillCheck') {
        const echo = recordsToRows(records);
        const seq = Number(echo[0]?.BillSeq);
        if (!Number.isInteger(seq) || seq <= 0) {
          throw new Error(`세금계산서 채번 실패: _SSLBillCheck echo의 BillSeq가 양의 정수가 아님(${JSON.stringify(echo[0]?.BillSeq)}) — 롤백`);
        }
        const no = echo[0]?.BillNo;
        if (no === null || no === undefined || String(no) === '') {
          throw new Error('세금계산서 채번 실패: _SSLBillCheck echo에 BillNo 없음 (롤백)');
        }
        billSeq = seq;
        billNo = no;
      } else if (step.sp === '_SSLBillItemCheck') {
        const echo = recordsToRows(records);
        const echoByIdxNo = new Map(echo.map((e) => [Number(e.IDX_NO), e]));
        itemRows = itemRows.map((it, i) => {
          const matched = echoByIdxNo.get(i + 1);
          const serl = Number(matched?.BillSerl);
          if (!matched || !Number.isInteger(serl) || serl <= 0) {
            throw new Error(`쓰기 체인 이상: _SSLBillItemCheck echo 매칭 실패(IDX_NO=${i + 1}) — 롤백`);
          }
          return { ...it, _billSerl: serl };
        });
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows, billSeq, billNo, salesSeq };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}

// ─── m22(Delete) 11스텝 — 통제/NET-ZERO 원복 전용 (P0 §7, invoice_to_bill_jump.md §4) ────────────
//
// ⚠ run API(sl-parts-auto 오케스트레이터)는 이 함수를 호출하지 않는다 — 스모크/통제 하네스 전용
//   export다(브리프 명시). 정상 파이프라인은 항상 execBillSaveChain('A')만 쓴다.

/** m22 11스텝 정의 — P0 §7 표 그대로. `_SSLBillRelationDelete`/`_SSLSalesDelete`(★신규소싱, 2026-07-26
 *  sp_helptext 재조회)는 둘 다 `DataBlock1` 단일행(BillSeq/SalesSeq)만 읽는다(원문 확인). */
export const BILL_DELETE_STEPS = [
  { sp: '_SCOMGetCloseTypeQuery', serviceSeq: CLOSE_TYPE_SERVICE_SEQ, block: 'DataBlock1' }, // ord1 (4960)
  { sp: '_SCOMCloseCheck', serviceSeq: CLOSE_CHECK_SERVICE_SEQ, block: 'DataBlock1' }, // ord3 (2639)
  { sp: '_SCOMCloseItemCheck', serviceSeq: CLOSE_CHECK_SERVICE_SEQ, block: 'DataBlock2' }, // ord4 (2639)
  { sp: '_SSLDeleteBillSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord5 (4784)
  { sp: '_SSLDeleteSalesSum', serviceSeq: INVOICE_SUM_SERVICE_SEQ, block: 'DataBlock1' }, // ord6 (4784)
  { sp: '_SCOMSourceDailySave', serviceSeq: SOURCE_DAILY_SERVICE_SEQ, block: 'DataBlock1' }, // ord8 (3181)
  { sp: '_SSLBillCheck', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock1' }, // ord9 (2637)
  { sp: '_SSLSalesCheck', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock1' }, // ord10 (2629)
  { sp: '_SSLBillRelationDelete', serviceSeq: BILL_SERVICE_SEQ, block: 'DataBlock1' }, // ord11 (2637)
  { sp: '_SSLSalesDelete', serviceSeq: BILL_SALES_SERVICE_SEQ, block: 'DataBlock1' }, // ord12 (2629)
  { sp: '_SLGInOutDailyBatch', serviceSeq: IN_OUT_DAILY_BATCH_SERVICE_SEQ, block: 'DataBlock1' }, // ord14 (2619)
];

/** m22 체인이 EXEC할 수 있는 SP 전체 (게이트 검증용, 유니크 11종 — GetCloseType/CloseCheck/CloseItemCheck/
 *  DeleteBillSum/DeleteSalesSum/SourceDailySave/BillCheck/SalesCheck/BillRelationDelete/SalesDelete/
 *  InOutDailyBatch, 11스텝 중 SP명 중복 0). */
export const BILL_DELETE_SP_WHITELIST = new Set(BILL_DELETE_STEPS.map((s) => s.sp));

const BILL_DELETE_ALLOW_EMPTY_STEPS = new Set([
  '_SCOMGetCloseTypeQuery', '_SCOMCloseCheck', '_SCOMCloseItemCheck',
  '_SSLDeleteBillSum', '_SSLDeleteSalesSum', '_SCOMSourceDailySave', '_SLGInOutDailyBatch',
]);

/**
 * m22 삭제(WorkingTag='D') 대상 원장 직독 — 클라 입력을 신뢰하지 않고 `.206`에서 재조회한다
 * (`_queryInvoiceForDelvCfm` 선례와 동일 철학, 1806행). `_TSLSalesBillRelation`으로 대상 `SalesSeq`도
 * 함께 확보한다(§1 SourceDaily 상충해소 판정 — Bill 삭제는 연결된 Sales도 함께 삭제).
 *
 * `sourceDailyLinks`(Task 6b 추가) — 살아있는 `_TComSourceDaily`(FromTableSeq=18/ToTableSeq=20,
 * ToSeq=salesSeq) 링크행을 원문 그대로 읽어온다. ord17(저장) 당시 삽입된 값과 동일 키(FromSeq/FromSerl/
 * FromSubSerl/ToSeq/ToSerl/ToSubSerl)를 그대로 echo해야 `_SCOMSourceDailySave`가 같은 그룹으로 인식해
 * ADD_DEL=-1 역전행을 append한다(slpp4-task6b-report.md §실험1 — SP 소스 L508-528 "DELETE&UPDATE"
 * 분기, WorkingTag IN ('U','D')이면 무조건 이 분기로 들어가 OldToQty 기준 -1 INSERT). 클라 입력을
 * 신뢰하지 않고 이 시점에 라이브 재조회하는 이유는 `execBillSaveChain` 호출자가 넘긴 sourceLinks를
 * 재사용하면(다른 프로세스/시간차 호출) stale할 수 있어서다 — 항상 DB 원장이 정본.
 * @param {import('mssql').ConnectionPool} pool
 * @param {number} billSeq
 * @returns {Promise<{header:object, salesSeq:number, sourceDailyLinks:object[]}>}
 * @throws {Error} billSeq에 해당하는 세금계산서가 없으면
 */
async function _queryBillForDelete(pool, billSeq) {
  const headerResult = await pool.request()
    .input('billSeq', sql.Int, billSeq)
    .query(`
      SELECT BillSeq, BizUnit, SMExpKind, BillDate, SMBillType, UMBillKind, DeptSeq, EmpSeq,
             CustSeq, CurrSeq, ExRate
        FROM _TSLBill WITH (NOLOCK)
       WHERE CompanySeq = 1 AND BillSeq = @billSeq`);
  const header = headerResult.recordset?.[0] ?? null;
  if (!header) {
    throw new Error(`execBillDeleteChain: BillSeq=${billSeq} 세금계산서를 찾을 수 없습니다`);
  }
  const relResult = await pool.request()
    .input('billSeq', sql.Int, billSeq)
    .query(`
      SELECT TOP 1 SalesSeq FROM _TSLSalesBillRelation WITH (NOLOCK)
       WHERE CompanySeq = 1 AND BillSeq = @billSeq`);
  const salesSeq = Number(relResult.recordset?.[0]?.SalesSeq) || 0;

  let sourceDailyLinks = [];
  if (salesSeq > 0) {
    const sdResult = await pool.request()
      .input('salesSeq', sql.Int, salesSeq)
      .query(`
        SELECT FromSeq, FromSerl, FromSubSerl, ToSeq, ToSerl, ToSubSerl,
               FromQty, FromSTDQty, FromAmt, FromVAT, ToQty, ToSTDQty, PrevFromTableSeq
          FROM _TComSourceDaily WITH (NOLOCK)
         WHERE CompanySeq = 1 AND FromTableSeq = 18 AND ToTableSeq = 20 AND ToSeq = @salesSeq`);
    sourceDailyLinks = sdResult.recordset ?? [];
  }
  return { header, salesSeq, sourceDailyLinks };
}

/** m22 스텝별 fresh 봉투(순수함수) — Check 스텝은 저장 체인의 동일 SP 계약을 재사용(WorkingTag='D'만
 *  다름), Delete 2종은 §4.2(invoice_to_bill_jump.md) 원문 확정 계약(`{WorkingTag:'D', BillSeq}`/
 *  `{WorkingTag:'D', SalesSeq}` 단일행). `_SCOMSourceDailySave`는 Task 6b(slpp4-task6b-report.md
 *  §실험1)부터 `ctx.sourceDailyLinks`(라이브 재조회, `_queryBillForDelete`)를 그대로 echo해 역전한다. */
export function buildBillDeleteStepRows(sp, ctx) {
  const { header, billSeq, salesSeq, sourceDailyLinks } = ctx ?? {};
  const h = header ?? {};
  switch (sp) {
    case '_SCOMGetCloseTypeQuery':
      return [{ WorkingTag: 'D', BizUnit: h.BizUnit, DeptSeq: h.DeptSeq }];
    case '_SCOMCloseCheck':
      return [{
        WorkingTag: 'D',
        ServiceSeq: BILL_KWF_SELF_SERVICE_SEQ,
        MethodSeq: BILL_KWF_SELF_METHOD_SEQ,
        Date: h.BillDate,
        DateYM: typeof h.BillDate === 'string' ? h.BillDate.slice(0, 6) : undefined,
        BizUnit: h.BizUnit,
        DeptSeq: h.DeptSeq,
      }];
    case '_SCOMCloseItemCheck':
      return []; // 삭제 경로는 품목단위 마감체크 대상 미확인 — 0행(허용됨, BILL_DELETE_ALLOW_EMPTY_STEPS)
    case '_SSLDeleteBillSum':
      return billSeq > 0 ? [{ WorkingTag: 'D', BillSeq: billSeq }] : [];
    case '_SSLDeleteSalesSum':
      return salesSeq > 0 ? [{ WorkingTag: 'D', SalesSeq: salesSeq }] : [];
    case '_SCOMSourceDailySave': {
      // Task 6b(slpp4-task6b-report.md §실험1) 확정: `_SCOMSourceDailySave`는 행별 WorkingTag='D'만
      // 보면(스칼라 @WorkingTag는 무관 — 아래 execBillDeleteChain이 전 스텝에 ''을 보냄) SP 원문
      // L508-528 "DELETE&UPDATE" 분기로 들어가 ADD_DEL=-1 역전행을 append한다(SP가 DELETE하는 게
      // 아니라 append-only 원장에 -1을 쌓는 것 — 이 프로젝트의 확립된 사실과 일치). ord17(저장)이
      // 심은 것과 동일 키(FromSeq/FromSerl/FromSubSerl/ToSeq/ToSerl/ToSubSerl)를 그대로 echo해야
      // SP가 같은 그룹으로 인식한다 — `ctx.sourceDailyLinks`는 `_queryBillForDelete`가 라이브
      // `_TComSourceDaily`에서 그 키를 그대로 재조회한 결과라 안전하다(추측 대입 아님).
      // 링크가 0건이면(예: 이미 다른 경로로 역전됨) 빈 배열 — BILL_DELETE_ALLOW_EMPTY_STEPS 유지.
      return (sourceDailyLinks ?? []).map((link) => ({
        WorkingTag: 'D',
        FromTableSeq: 18,
        FromSeq: link.FromSeq,
        FromSerl: link.FromSerl,
        FromSubSerl: link.FromSubSerl ?? 0,
        ToTableSeq: 20,
        ToSeq: link.ToSeq,
        ToSerl: link.ToSerl,
        ToSubSerl: link.ToSubSerl ?? 0,
        FromQty: link.FromQty,
        FromSTDQty: link.FromSTDQty,
        FromAmt: link.FromAmt,
        FromVAT: link.FromVAT,
        ToQty: link.ToQty,
        ToSTDQty: link.ToSTDQty,
        PrevFromTableSeq: link.PrevFromTableSeq ?? 0,
      }));
    }
    case '_SSLBillCheck':
      return [{
        WorkingTag: 'D',
        BillSeq: billSeq,
        BizUnit: h.BizUnit,
        SMExpKind: h.SMExpKind,
        BillDate: h.BillDate,
        SMBillType: h.SMBillType,
        UMBillKind: h.UMBillKind,
        DeptSeq: h.DeptSeq,
        EmpSeq: h.EmpSeq,
        CustSeq: h.CustSeq,
        CurrSeq: h.CurrSeq,
        ExRate: h.ExRate,
      }];
    case '_SSLSalesCheck':
      return salesSeq > 0 ? [{
        WorkingTag: 'D',
        SalesSeq: salesSeq,
        BizUnit: h.BizUnit,
        SMExpKind: h.SMExpKind,
        SalesDate: h.BillDate,
        DeptSeq: h.DeptSeq,
        EmpSeq: h.EmpSeq,
        CustSeq: h.CustSeq,
        CurrSeq: h.CurrSeq,
        ExRate: h.ExRate,
      }] : [];
    case '_SSLBillRelationDelete':
      return [{ WorkingTag: 'D', BillSeq: billSeq }]; // §4.2 원문 확정 계약
    case '_SSLSalesDelete':
      return salesSeq > 0 ? [{ WorkingTag: 'D', SalesSeq: salesSeq }] : [];
    case '_SLGInOutDailyBatch':
      return BILL_INOUT_TYPE == null ? [] : [{ WorkingTag: 'D', InOutSeq: salesSeq || 0, InOutType: BILL_INOUT_TYPE }];
    default:
      throw new Error(`buildBillDeleteStepRows: 미등록 스텝 SP(${sp}) — Bill 삭제 체인 전용 함수`);
  }
}

/**
 * 3569 세금계산서 삭제(m22, WorkingTag='D') 실행기 — **통제/NET-ZERO 원복 전용**(브리프 명시). run
 * API는 이 함수를 절대 호출하지 않는다 — `execBillSaveChain`이 만든 것을 스모크/리뷰 하네스가 되돌릴 때만
 * 쓴다. 11스텝(P0 §7), `_SSLBillRelationDelete`가 `_TSLBill`+`_TSLBillItem`+`_TSLSalesBillRelation`을
 * BillSeq 스코프 전체 DELETE, `_SSLSalesDelete`가 `_TSLSales`+`_TSLSalesItem`을 SalesSeq 스코프 전체
 * DELETE(둘 다 부분삭제 위험 없음 — 조인키가 BillSeq/SalesSeq 단일, invoice_to_bill_jump.md §4.2).
 *
 * ⚠ NET-ZERO 주의(§4.3, invoice_to_bill_jump.md): 삭제는 `_SCOMLog`/`_SCOMDeleteLog`가 5개 `*Log`
 *   테이블(`_TSLBillLog`/`_TSLBillItemLog`/`_TSLSalesBillRelationLog`/`_TSLSalesLog`/`_TSLSalesItemLog`)에
 *   항상 순증 잔재를 남긴다. 저장(m3)측 5개 `_SCOMLog` 호출은 `WorkingTag IN ('U','D')` 내부 가드로
 *   신규생성('A') 전용 저장에서는 무잔재이나, 'U' 포함 저장은 로그를 남긴다 — WorkingTag별 delta 실측은
 *   Task 6 소관(브리프 §4항 명시).
 *
 * 단일 tx. 어느 스텝이든 `Status≠0` → rollback + `{ok:false, rows}`.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{billSeq:number}} payload
 * @param {number} userSeq
 * @returns {Promise<{ok:true, rows:object[]}|{ok:false, rows:object[]}>}
 */
export async function execBillDeleteChain(pool, payload, userSeq) {
  if (!isPartsAutoBillWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (SL_PARTS_AUTO_WRITE_BILL).');
  }
  const seq = Number(payload?.billSeq);
  if (!Number.isInteger(seq) || seq <= 0) {
    throw new Error(`execBillDeleteChain: billSeq가 유효하지 않습니다 (${JSON.stringify(payload?.billSeq)})`);
  }

  const { header, salesSeq, sourceDailyLinks } = await _queryBillForDelete(pool, seq);

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const step of BILL_DELETE_STEPS) {
      if (!BILL_DELETE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const rows = buildBillDeleteStepRows(step.sp, { header, billSeq: seq, salesSeq, sourceDailyLinks });
      if (rows.length === 0) {
        if (!BILL_DELETE_ALLOW_EMPTY_STEPS.has(step.sp)) {
          throw new Error(`쓰기 체인 이상: ${step.sp} 입력 0행(허용되지 않는 스텝) — 롤백`);
        }
        console.log(`[sl-bill-write] delete/${step.sp} skipped (입력 0행 — 정상 no-op)`);
        continue;
      }
      const xml = `<ROOT>${rows.map((row, i) => _serializeRow(step.block, row, i)).join('')}</ROOT>`;
      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), '');
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, BILL_PGM_SEQ);
      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[sl-bill-write] delete/${step.sp} ${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[sl-bill-write] delete/${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }
    }
    await tx.commit();
    return { ok: true, rows: lastRows };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // [R-30 / 2026-07-29] 롤백 실패를 삼키지 않는다.
      // 실사고: 출장검사 통제 1차에서 이 자리의 롤백이 실패했는데 호출측이 알 수 없어
      //        운영 테이블에 잔재 1행이 남았다. `catch {}` 가 그 사실을 통째로 숨겼다.
      // 설계: 원래 에러(err)는 그대로 throw 해 기존 동작을 보존하고, 롤백 실패만 플래그·로그로 승격한다.
      //      정상 경로(롤백 성공)는 동작이 완전히 동일하다 — 무회귀.
      // benign = 트랜잭션이 시작되지 않았거나 이미 롤백된 경우 → 잔재 없음(원 주석의 의도).
      //          판별 못 하면 위험으로 취급한다(fail-safe).
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[ksXmlWrite] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message,
          rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}
