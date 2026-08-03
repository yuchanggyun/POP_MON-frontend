// /scm/exam-plans — 출장검사계획등록현황(2002641, FrmPDTDYexamRegList_evdm) 웹 전환.
// 조회 SP evdm_SPDTDYexamPlanRegListQuery (svc 2000089.m8 직결SP형 — 쓰기화면 2000061과 같은 서비스).
//
// 계약 근거: docs/scm-web/probes/exam_plans_contract.md (+ 2026-08-03 .206 원문 69줄 재확인)
//   · 봉투 : /ROOT/DataBlock1 **4필드** ResDateFr(8) ResDateTo(8) ItemNo(80) ItemName(80)
//   · 출력 : 15컬럼, 동명 중복 0 — A.CustSeq 포함
//   · 정렬 : SP 가 `ORDER BY ExamSeq, ExamSerl` 를 갖는다 → ★웹은 재정렬하지 않는다.
//
// ★스코핑 — SP 에 거래처 필터가 **아예 없다**(WHERE L61~65 에 CustSeq 조건 없음).
//   봉투에도 CustSeq 필드가 없어 필터를 밀어넣을 수도 없다. 따라서 스코핑은 100% 앱 전담이며
//   `enforceCustScope` 가 유일한 방어선이다. 다른 화면처럼 "SP 필터 + 앱 필터" 이중이 아니다.
//   ⇒ 협력사 조회 시 SP 는 전 거래처를 반환하고 앱이 거른다. 데이터가 커지면 비효율이지만 안전하다.
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

export const EXAM_PLANS_PGM_SEQ = 2002641;

const YMD = /^\d{8}$/;
// SP 파라미터 선언 기준 상한 — NVARCHAR(80) 이므로 **80자**(바이트 아님).
const cleanText = (v, max = 80) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');

/** 봉투 4필드 (.206 원문 L33~L38 OPENXML WITH 절 실측) */
export function buildExamPlansFields(filters) {
  const f = filters ?? {};
  return {
    ResDateFr: cleanYmd(f.dateFr),
    ResDateTo: cleanYmd(f.dateTo),
    ItemNo: cleanText(f.itemNo),
    ItemName: cleanText(f.itemName),
  };
}

/**
 * 날짜 필수 — 다른 SCM 화면과 동일 방침.
 * ★SP 는 `@ResDateFr=''` 이면 조건을 통과시키므로 빈값이면 전 기간 스캔이 된다.
 */
export function validateExamPlansFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '검사예정일 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '검사예정일 시작이 종료보다 늦습니다.';
  return null;
}

export async function queryExamPlans(pool, session, filters, scope) {
  const rows = await execQuerySp(pool, 'evdm_SPDTDYexamPlanRegListQuery', buildExamPlansFields(filters), {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  // ★정렬을 다시 하지 않는다 — SP 의 ORDER BY(ExamSeq, ExamSerl)가 계약이다.
  return enforceCustScope(rows, scope);
}
