/**
 * 부품판매 자동 파이프라인 Phase 2 Task 4 — 실행이력 기록 모듈 (웹 전용 append-only).
 *
 * 대상 테이블(DDL 운영 .206 실행 완료):
 *   docs/erp-sl-parts-auto/ddl/EVDM_TSLPartsAutoRun.sql      (헤더, IDENTITY RunSeq)
 *   docs/erp-sl-parts-auto/ddl/EVDM_TSLPartsAutoRunItem.sql  (수주별 단계, append-only, IDENTITY RunItemSeq)
 *
 * ⚠ 쓰기 허용 대상 = 이 웹 전용 2테이블뿐. 운영 ERP 테이블 직접 DML 금지.
 * ⚠ 파라미터화 쿼리 필수(req.input 바인딩). f-string/문자열 결합 금지.
 * ⚠ CompanySeq=1 고정(조회 경로 정합). RunDateTime/StepDateTime = 서버시각 GETDATE().
 * Status 정본(DDL 주석) = 'O'=OK 'F'=FAIL 'S'=SKIP(재판정 탈락) 'R'=RESUME(기존문서 감지 건너뜀).
 */
import sql from 'mssql';

const RUN_TABLE = 'EVDM_TSLPartsAutoRun';
const ITEM_TABLE = 'EVDM_TSLPartsAutoRunItem';

const STATUS_VALUES = new Set(['O', 'F', 'S', 'R']);

function positiveInt(v, label) {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new Error(`${label}는 양의 정수여야 합니다 (받은 값: ${v})`);
  return n;
}

function nonNegativeInt(v, label) {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${label}는 0 이상의 정수여야 합니다 (받은 값: ${v})`);
  return n;
}

function nullableInt(v) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  if (!Number.isInteger(n)) throw new Error(`invoiceSeq/billSeq must be integer or null (received: ${v})`);
  return n;
}

/** 문자열을 max 길이로 절단. null/undefined는 null 유지 (ErrMsg 등 원문 절단 저장). */
export function truncate(v, max) {
  if (v === null || v === undefined) return null;
  const s = String(v);
  return s.length > max ? s.slice(0, max) : s;
}

/**
 * 실행 헤더 1건 생성. Ok/Fail/Skip 카운트 0 초기화, CompanySeq=1 고정, RunDateTime=GETDATE()(서버시각).
 * @param {import('mssql').ConnectionPool} pool
 * @param {{userSeq:number, targetCnt:number}} args
 * @returns {Promise<number>} runSeq (IDENTITY, SCOPE_IDENTITY()로 반환)
 */
export async function createRun(pool, { userSeq, targetCnt } = {}) {
  const uSeq = positiveInt(userSeq, 'userSeq');
  const tCnt = nonNegativeInt(targetCnt, 'targetCnt');

  const req = pool.request();
  req.input('UserSeq', sql.Int, uSeq);
  req.input('TargetCnt', sql.Int, tCnt);
  const result = await req.query(`
    INSERT INTO ${RUN_TABLE} (CompanySeq, RunDateTime, UserSeq, TargetCnt, OkCnt, FailCnt, SkipCnt)
    VALUES (1, GETDATE(), @UserSeq, @TargetCnt, 0, 0, 0);
    SELECT SCOPE_IDENTITY() AS RunSeq;
  `);
  const runSeq = Number(result.recordset?.[0]?.RunSeq);
  if (!Number.isInteger(runSeq) || runSeq <= 0) {
    throw new Error('createRun: RunSeq 채번 실패 (SCOPE_IDENTITY 반환값 이상)');
  }
  return runSeq;
}

/**
 * 수주 1건의 단계 이력 1행 INSERT (append-only, UPDATE 없음).
 * ErrMsg는 1000자로 절단 저장(원문 그대로, 잘림만 적용).
 * ⚠ runSeq는 createRun 반환값을 그대로 전달하는 계약(호출자 보장) — 헤더 존재 미검증(DDL FK 없음). 오탈자 runSeq는 고아 RunItem 유발 가능.
 * @param {import('mssql').ConnectionPool} pool
 * @param {{
 *   runSeq:number, orderSeq:number, step?:number, status:('O'|'F'|'S'|'R'),
 *   invoiceSeq?:number|null, invoiceNo?:string|null,
 *   billSeq?:number|null, billNo?:string|null, errMsg?:string|null
 * }} args step 기본값 1(거래명세서).
 * @returns {Promise<void>}
 */
export async function logStep(pool, {
  runSeq, orderSeq, step = 1, status,
  invoiceSeq = null, invoiceNo = null, billSeq = null, billNo = null, errMsg = null,
} = {}) {
  // 모든 검증을 pool.request() 전에 수행 (fail-loud 원칙)
  const rSeq = positiveInt(runSeq, 'runSeq');
  const oSeq = positiveInt(orderSeq, 'orderSeq');
  const stepNum = Number(step);
  if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 3) {
    throw new Error(`step은 1(거래명세서)|2(출고확정)|3(세금계산서)여야 합니다 (받은 값: ${step})`);
  }
  if (!STATUS_VALUES.has(status)) {
    throw new Error(`status는 'O'|'F'|'S'|'R' 중 하나여야 합니다 (받은 값: ${status})`);
  }
  const invSeq = nullableInt(invoiceSeq);
  const billSeqVal = nullableInt(billSeq);

  const req = pool.request();
  req.input('RunSeq', sql.Int, rSeq);
  req.input('OrderSeq', sql.Int, oSeq);
  req.input('Step', sql.TinyInt, stepNum);
  req.input('Status', sql.NChar(1), status);
  req.input('InvoiceSeq', sql.Int, invSeq);
  req.input('InvoiceNo', sql.NVarChar(50), truncate(invoiceNo, 50));
  req.input('BillSeq', sql.Int, billSeqVal);
  req.input('BillNo', sql.NVarChar(50), truncate(billNo, 50));
  req.input('ErrMsg', sql.NVarChar(1000), truncate(errMsg, 1000));
  await req.query(`
    INSERT INTO ${ITEM_TABLE}
      (RunSeq, CompanySeq, OrderSeq, Step, Status, InvoiceSeq, InvoiceNo, BillSeq, BillNo, ErrMsg, StepDateTime)
    VALUES (@RunSeq, 1, @OrderSeq, @Step, @Status, @InvoiceSeq, @InvoiceNo, @BillSeq, @BillNo, @ErrMsg, GETDATE());
  `);
}

/**
 * 실행 헤더 카운트 마감(UPDATE). 존재하지 않는 runSeq면 에러(조용한 무반응 금지).
 * @param {import('mssql').ConnectionPool} pool
 * @param {{runSeq:number, okCnt:number, failCnt:number, skipCnt:number}} args
 * @returns {Promise<void>}
 */
export async function closeRun(pool, { runSeq, okCnt, failCnt, skipCnt } = {}) {
  const rSeq = positiveInt(runSeq, 'runSeq');
  const ok = nonNegativeInt(okCnt, 'okCnt');
  const fail = nonNegativeInt(failCnt, 'failCnt');
  const skip = nonNegativeInt(skipCnt, 'skipCnt');

  const req = pool.request();
  req.input('RunSeq', sql.Int, rSeq);
  req.input('OkCnt', sql.Int, ok);
  req.input('FailCnt', sql.Int, fail);
  req.input('SkipCnt', sql.Int, skip);
  const result = await req.query(`
    UPDATE ${RUN_TABLE} SET OkCnt=@OkCnt, FailCnt=@FailCnt, SkipCnt=@SkipCnt WHERE RunSeq=@RunSeq;
  `);
  if ((result.rowsAffected?.[0] ?? 0) === 0) {
    throw new Error(`closeRun: RunSeq=${rSeq} 대상 없음 (createRun 미실행 또는 오탈자)`);
  }
}
