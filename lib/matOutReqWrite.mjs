// frontend/lib/matOutReqWrite.mjs
// 자재출고요청입력(추가)_evdm (PgmSeq 2002642) — 저장 체인 (쓰기).
//
// ⛔ 게이트 기본 OFF. `MATOUT_REQ_WRITE_ENABLED === 'true'` 일 때만 실행된다.
//    .71 선행 통제 → NET-ZERO 증적 → 사장 결재 전까지 켜지 않는다.
//
// 계약 정본: docs/erp-matout-web/probes/matout_write_contract.md (.206 원문 실측 2026-07-29)
// 구현 패턴: 구매요청(1125) `execPoReqWrite` 와 동형 — 공용 `_runChain` 이 아니라 **전용 실행기**다.
//   이유: 부수 SP(확정·진행연결)는 공유 봉투가 아니라 **자기 서비스 스키마의 전용 DataBlock1** 을
//         요구한다. 같은 'DataBlock1' 이라도 @ServiceSeq 가 2988(헤더)이냐 3181(진행연결)이냐에 따라
//         파싱 정의가 완전히 다르다(2988 = FactUnit/OutReqNo… / 3181 = FromPgmSeq/FromTableSeq…).
//         한 봉투로 전 스텝을 흘리면 부수 SP가 **0행을 파싱하고 쓰기 없이 성공처럼 커밋**한다.
import { sql } from './db.mjs';
import {
  buildMultiBlockWriteEnvelope, recordsToRows, hasErrorRows,
} from './ksXmlWrite.mjs';

/** 원화면 PgmSeq — SP 내부 분기·진행연결 PgmSeq 스탬프에 쓰인다. */
export const MATOUT_REQ_PGM_SEQ = 2002642;

/** 체인 기본 서비스 — 데이터-자재출고요청(2988). 미등재 스텝의 폴백. */
export const MATOUT_REQ_SERVICE_SEQ = 2988;

/** 데이터-자재출고요청_evdm(2000182) — EVDM 자재저장 전용. */
export const MATOUT_REQ_EVDM_SERVICE_SEQ = 2000182;

/** 데이터-확정(2609) — 확정 삭제/생성. */
export const CONFIRM_SERVICE_SEQ = 2609;

/** 데이터_진행연결관리(3181). */
export const SOURCE_DAILY_SERVICE_SEQ = 3181;

/** 데이터-프로젝트진행연결관리(5419) — 프로젝트 축. PJT 없는 요청은 링크행 0. */
export const PJT_SOURCE_DAILY_SERVICE_SEQ = 5419;

/**
 * 원천 BOM 오더 테이블(`evdm_TPDSpecBomOrderBuyReq`)의 ProgTableSeq — **참고값**이다.
 * 구매요청(1125)과 같은 상류다. 실측: `FromTableSeq=2000006` 생성 화면 = 1125(655,255) · 2002642(308,416).
 *
 * ⚠ **링크행에 이 값을 하드코딩하지 마라.** From 축은 자재 라인의 `ProgFromTableSeq` 에서 온다.
 *   `.206` 2026년 라인 분포: `ProgFromTableSeq` = NULL 203,254행 / 2000006 105,519행 **두 부류**다.
 *   하드코딩하면 NULL 라인에 없는 상류를 붙이게 된다. (아래 buildMatOutSourceDailyRows 참조)
 */
export const FROM_TABLE_SEQ_BOMORDER = 2000006;

/**
 * 대상 자재출고요청 라인 테이블(`_TPDMMOutReqItem`)의 ProgTableSeq.
 * 실측: `ToTableSeq=24` 를 만드는 화면은 **2002642·1035 둘뿐**이다(교차 확인).
 */
export const TO_TABLE_SEQ_OUTREQITEM = 24;

/** 확정 대상 테이블명 — `_SCOMConfirmDelete` DataBlock1 의 TableName 표식. */
export const CONFIRM_TABLE_NAME = '_TPDMMOutReqM';

/**
 * 저장 체인 — ev3「저장」→ m3.4 (K-WF `mi_svc=2000181/1`) 의 ord 순서 그대로.
 * `serviceSeq` 는 K-WF `ProcessServiceSeq` 실측값이며 **스텝마다 다르다**.
 */
export const MATOUT_REQ_SAVE_STEPS = [
  { ord: 2, sp: '_SCOMConfirmDelete', serviceSeq: CONFIRM_SERVICE_SEQ, envelope: 'confirmDelete' },
  { ord: 3, sp: '_SPDMMOutReqCheck', serviceSeq: MATOUT_REQ_SERVICE_SEQ, envelope: 'shared' },
  { ord: 5, sp: '_SPDMMOutReqGoodCheck', serviceSeq: MATOUT_REQ_SERVICE_SEQ, envelope: 'shared' },
  { ord: 6, sp: '_SPDMMOutReqItemCheck', serviceSeq: MATOUT_REQ_SERVICE_SEQ, envelope: 'shared' },
  { ord: 7, sp: '_SPDMMOutReqSave', serviceSeq: MATOUT_REQ_SERVICE_SEQ, envelope: 'shared' },
  { ord: 8, sp: '_SPDMMOutReqGoodSave', serviceSeq: MATOUT_REQ_SERVICE_SEQ, envelope: 'shared' },
  { ord: 9, sp: '_SCOMSourceDailySave', serviceSeq: SOURCE_DAILY_SERVICE_SEQ, envelope: 'sourceDaily' },
  // ★ 저장만 EVDM 판을 탄다. 시트삭제(m4)·삭제(m5)는 `_SPDMMOutReqItemSave`(2988/9)다 —
  //   섞으면 `EVDM_TPDMMOutReqItem`(SerialNo 확장)이 기록되지 않는다.
  { ord: 10, sp: 'evdm_SPDMMOutReqItemSave', serviceSeq: MATOUT_REQ_EVDM_SERVICE_SEQ, envelope: 'shared' },
  { ord: 11, sp: '_SCOMSourceDailySave', serviceSeq: PJT_SOURCE_DAILY_SERVICE_SEQ, envelope: 'pjtSourceDaily' },
  { ord: 12, sp: '_SCOMConfirmCreate', serviceSeq: CONFIRM_SERVICE_SEQ, envelope: 'confirmCreate' },
];

/** 쓰기 화이트리스트 — 체인에 등재된 SP만 EXEC 가능. */
export const MATOUT_REQ_WRITE_SP_WHITELIST = new Set(MATOUT_REQ_SAVE_STEPS.map((s) => s.sp));

/** 게이트 — 기본 OFF. 문자열 'true' 만 통과시킨다(오타·'1'·'yes' 는 차단). */
export function isMatOutReqWriteEnabled() {
  return process.env.MATOUT_REQ_WRITE_ENABLED === 'true';
}

/**
 * 진행연결 링크행 — 자재 라인 1건당 `_TCOMSourceDaily` 1행.
 * 구매요청 `buildSourceDailyRows` 와 동형이나 **To 축이 다르다**:
 *   구매요청 ToTableSeq=12(`_TPUORDPOReqItem`) / 자재출고요청 **24**(`_TPDMMOutReqItem`).
 *
 * ★ From 축은 **자재 라인의 `ProgFrom*` 을 그대로 옮긴 것**이다(하드코딩 아님).
 *   `.206` 실측 대조 — 링크행과 라인이 1:1로 일치한다:
 *     `FromTableSeq = ProgFromTableSeq` · `FromSeq = ProgFromSeq` · `FromSerl = ProgFromSerl`
 *   예: 링크(2000006, 1347, 7417) ↔ 라인(2000006, 1347, 7417) — OutReqSeq 119509 / Serl 1
 *
 * 실측 표본(2002642, ADD_DEL=1): ToSeq=OutReqSeq · ToSerl=OutReqItemSerl · ToSubSerl=0
 *   FromQty=FromSTDQty=ToQty · Amt/VAT=0 · PrevFromTableSeq=0
 *
 * ⚠ `ProgFromTableSeq` 가 없는 라인은 **스킵**한다(sourceless — `.206` 2026년 203,254행이 NULL이다).
 *   상류가 없는 라인에 링크행을 만들면 고아 행이 생겨 진행연결이 오염된다.
 */
export function buildMatOutSourceDailyRows(itemRows, outReqSeq) {
  const out = [];
  for (const it of itemRows ?? []) {
    // 상류 3축이 모두 있어야 링크행이 성립한다. 하나라도 없으면 sourceless.
    const fromTableSeq = Number(it.ProgFromTableSeq);
    const fromSeq = Number(it.ProgFromSeq);
    if (!Number.isInteger(fromTableSeq) || fromTableSeq <= 0) continue;
    if (!Number.isInteger(fromSeq) || fromSeq <= 0) continue;
    const qty = it.Qty ?? 0;
    // 기준단위수량 케이싱은 `.206` 이 `StdUnitQty`(소문자 Std)다. 점프 출력 shape(`STDUnitQty`)도 받는다 —
    // 3181 DataBlock1 은 이 값이 비어도 조용히 0이 되는 silent 클래스라 폴백을 둔다.
    const stdQty = it.StdUnitQty ?? it.STDUnitQty ?? qty;
    out.push({
      WorkingTag: 'A',
      FromTableSeq: fromTableSeq,
      FromSeq: fromSeq,
      FromSerl: Number(it.ProgFromSerl) || 0,
      FromSubSerl: Number(it.ProgFromSubSerl) || 0,
      ToTableSeq: TO_TABLE_SEQ_OUTREQITEM,
      ToSeq: outReqSeq,
      ToSerl: it.OutReqItemSerl,
      ToSubSerl: 0,
      FromQty: qty,
      FromSTDQty: stdQty,
      FromAmt: 0,
      FromVAT: 0,
      ToQty: qty,
      ToSTDQty: stdQty,
      ToPrice: 0,
      ToAmt: 0,
      ToVAT: 0,
      DomAmt: 0,
      DomVAT: 0,
      PrevFromTableSeq: 0,
    });
  }
  return out;
}

/**
 * 프로젝트 진행연결(5419) 링크행 — **PJT가 붙은 라인만**.
 * 실측: 2002642 의 2026년 링크행 110,758개가 전부 `FromTableSeq=2000006/ToTableSeq=24` 한 쌍이었다.
 * 즉 프로젝트 축 링크행은 관측되지 않았다 → PJT 없는 요청에서는 **빈 배열이 정상**이다.
 * ⚠ PJT 요청의 From 축은 **미확정**이다. 확정 전까지 빈 배열을 반환해 무동작으로 둔다.
 */
export function buildMatOutPjtSourceDailyRows(itemRows) {
  const hasPjt = (itemRows ?? []).some((it) => Number(it.PJTSeq) > 0);
  if (!hasPjt) return [];
  // 미확정 경로 — 추측으로 링크행을 만들면 진행연결이 오염된다. 명시적으로 막는다.
  throw new Error(
    '프로젝트 진행연결(5419) 링크행 계약이 미확정이다 — PJT 라인이 포함된 저장은 지원하지 않는다',
  );
}

/**
 * Check echo 를 원본 행에 **병합**한다 — 교체하지 않는다.
 *
 * echo 는 그 SP 가 속한 서비스의 블록 스키마로만 돌아온다. 후속 스텝이 **다른 서비스**라면
 * 그 서비스에만 있는 필드(예: EVDM 2000182 의 `SerialNo`)가 echo 에 없어 통째로 교체하면 사라진다.
 * → 원본을 바탕에 두고 echo 로 덮어써 **채번된 Serl 은 받고 payload 필드는 지키는** 것이 옳다.
 *
 * 행수가 다르면 대응을 신뢰할 수 없으므로 echo 를 그대로 쓴다(SP 가 행을 늘리거나 줄인 경우).
 */
export function mergeEcho(originalRows, echoRows) {
  if (!echoRows?.length) return originalRows;
  if (echoRows.length !== originalRows.length) return echoRows;
  return originalRows.map((orig, i) => ({ ...orig, ...echoRows[i] }));
}

/** 확정 삭제 봉투 — 재저장 시 기존 확정행을 지운다. TableName 표식만 싣는다. */
export function buildConfirmDeleteRows(outReqSeq) {
  return [{ WorkingTag: 'A', TableName: CONFIRM_TABLE_NAME, CfmSeq: outReqSeq ?? 0, CfmSerl: 0, CfmSubSerl: 0 }];
}

/** 확정 생성 봉투 — CfmSeq = 채번된 OutReqSeq. 공유 헤더 봉투를 넘기면 CfmSeq=0 고아행이 생긴다. */
export function buildConfirmCreateRows(outReqSeq) {
  return [{ WorkingTag: 'A', TableName: CONFIRM_TABLE_NAME, CfmSeq: outReqSeq, CfmSerl: 0, CfmSubSerl: 0 }];
}

/**
 * 스텝별 봉투를 만든다. 순수 함수 — 테스트 대상.
 * @param {string} kind - step.envelope
 */
export function buildStepEnvelope(kind, ctx) {
  const { headerRows, goodRows, itemRows, outReqSeq } = ctx;
  switch (kind) {
    case 'shared':
      // 헤더=DataBlock1 / 공정품=DataBlock2 / 자재=DataBlock3 (SP별 _SCAOpenXmlToTemp 실측)
      return buildMultiBlockWriteEnvelope({
        DataBlock1: headerRows, DataBlock2: goodRows, DataBlock3: itemRows,
      });
    case 'sourceDaily':
      return buildMultiBlockWriteEnvelope({ DataBlock1: buildMatOutSourceDailyRows(itemRows, outReqSeq) });
    case 'pjtSourceDaily':
      return buildMultiBlockWriteEnvelope({ DataBlock1: buildMatOutPjtSourceDailyRows(itemRows) });
    case 'confirmDelete':
      return buildMultiBlockWriteEnvelope({ DataBlock1: buildConfirmDeleteRows(outReqSeq) });
    case 'confirmCreate':
      return buildMultiBlockWriteEnvelope({ DataBlock1: buildConfirmCreateRows(outReqSeq) });
    default:
      throw new Error(`알 수 없는 봉투 종류: ${kind}`);
  }
}

/**
 * 자재출고요청 저장 실행.
 *
 * ⛔ 게이트 OFF 면 즉시 예외. 운영에서 켜기 전 반드시:
 *    ① `.71` 선행 통제 성공 ② NET-ZERO(A→U→D 원복) 증적 ③ 사장 결재
 *
 * ⚠ **채번 브리지는 미검증이다.** 구매요청은 `_SPUORDPOReqCheck` echo 에서 POReqSeq 를 받는데,
 *    자재출고요청의 `_SPDMMOutReqCheck` 가 같은 형태로 OutReqSeq 를 돌려주는지는 **실행으로만 확인된다**.
 *    확인 전까지 echo 에 OutReqSeq 가 없으면 **롤백**한다(추측으로 0을 쓰면 고아 전표가 된다).
 *
 * @param {object} payload - { header, goods, items }
 */
export async function execMatOutReqSave(pool, payload, userSeq) {
  if (!isMatOutReqWriteEnabled()) {
    throw new Error('쓰기 경로가 비활성화되어 있습니다 (MATOUT_REQ_WRITE_ENABLED).');
  }
  const { header, goods, items } = payload ?? {};
  if (!header || !Array.isArray(items) || items.length === 0) {
    throw new Error('header 와 items 는 필수입니다');
  }

  let headerRows = [{ ...header, WorkingTag: 'A' }];
  let goodRows = (goods ?? []).map((g) => ({ ...g, WorkingTag: 'A' }));
  let itemRows = items.map((it) => ({ ...it, WorkingTag: 'A' }));
  let outReqSeq = null;
  let outReqNo = null;

  const tx = new sql.Transaction(pool);
  try {
    await tx.begin();
    let lastRows = [];
    for (const step of MATOUT_REQ_SAVE_STEPS) {
      if (!MATOUT_REQ_WRITE_SP_WHITELIST.has(step.sp)) {
        throw new Error(`SP not in write whitelist: ${step.sp}`);
      }
      const xml = buildStepEnvelope(step.envelope, { headerRows, goodRows, itemRows, outReqSeq });

      const req = new sql.Request(tx);
      req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
      req.input('xmlFlags', sql.Int, 2);
      req.input('ServiceSeq', sql.Int, step.serviceSeq);
      req.input('WorkingTag', sql.NVarChar(10), ''); // 행별 WorkingTag 가 구동(스칼라 게이트 없음)
      req.input('CompanySeq', sql.Int, 1);
      req.input('LanguageSeq', sql.Int, 1);
      req.input('UserSeq', sql.Int, userSeq);
      req.input('PgmSeq', sql.Int, MATOUT_REQ_PGM_SEQ);

      const started = Date.now();
      const result = await req.execute(step.sp);
      const records = result.recordset ?? [];
      console.log(`[matout-req-write] ord${step.ord}/${step.sp} @${step.serviceSeq} `
        + `${Date.now() - started}ms rows=${records.length}`);
      lastRows = records;

      if (hasErrorRows(records)) {
        await tx.rollback();
        console.warn(`[matout-req-write] ord${step.ord}/${step.sp} rolled back (Status != 0)`);
        return { ok: false, rows: records };
      }

      // ── 채번 브리지: ord3 Check echo 에서 OutReqSeq/OutReqNo 를 받아 전 계층에 전파 ──
      if (step.sp === '_SPDMMOutReqCheck') {
        const echo = recordsToRows(records);
        outReqSeq = echo[0]?.OutReqSeq;
        outReqNo = echo[0]?.OutReqNo;
        if (outReqSeq === null || outReqSeq === undefined) {
          throw new Error('자재출고요청 채번 실패: _SPDMMOutReqCheck echo 에 OutReqSeq 없음 (롤백)');
        }
        headerRows = headerRows.map((h) => ({ ...h, OutReqSeq: outReqSeq, OutReqNo: outReqNo }));
        goodRows = goodRows.map((g) => ({ ...g, OutReqSeq: outReqSeq }));
        itemRows = itemRows.map((i) => ({ ...i, OutReqSeq: outReqSeq }));
      }

      // ── Serl 브리지: 공정품/자재 Check echo 의 Serl 을 되받아 To 키로 쓴다 ──
      //
      // ★ 교체가 아니라 **병합**이다. echo 는 서비스 2988 의 DataBlock3 스키마(41필드)로 돌아오는데
      //   EVDM 저장(ord10, svc 2000182)이 요구하는 `SerialNo` 가 **그 스키마에 없다.**
      //   통째로 교체하면 그 필드가 지워져 `EVDM_TPDMMOutReqItem.SerialNo`(NOT NULL) INSERT 가 깨진다.
      //   (.71 통제 1·2차에서 실제로 이 오류로 실패 — 원본 필드를 보존하고 echo 를 덮어씌운다.)
      if (step.sp === '_SPDMMOutReqGoodCheck') {
        goodRows = mergeEcho(goodRows, recordsToRows(records));
      }
      if (step.sp === '_SPDMMOutReqItemCheck') {
        itemRows = mergeEcho(itemRows, recordsToRows(records));
      }
    }
    await tx.commit();
    return { ok: true, outReqSeq, outReqNo, rows: lastRows };
  } catch (err) {
    try {
      await tx.rollback();
    } catch (rollbackErr) {
      // R-30: 롤백 실패를 삼키지 않는다. 원 에러는 그대로 throw, 롤백 실패만 플래그·로그로 승격.
      const benign = /no transaction|not begun|already rolled|no active transaction/i
        .test(rollbackErr?.message ?? '');
      if (err && typeof err === 'object') {
        err.rollbackFailed = !benign;
        err.rollbackError = rollbackErr;
      }
      if (!benign) {
        console.error('[matout-req-write] ROLLBACK FAILED — 운영 데이터에 잔재가 남았을 수 있다', {
          original: err?.message, rollback: rollbackErr?.message,
        });
      }
    }
    throw err;
  }
}
