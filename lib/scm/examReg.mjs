// /scm/exam-plan-reg — 출장검사계획등록(2000061) 웹 전환. SCM Phase 2 (쓰기).
//
// 계약 근거: docs/scm-web/probes/exam_reg_write_contract.md
//   · 조회 : evdm_SPDTDYexamRegListQuery (svc 2000089.m1) — 수주 후보 목록
//   · 저장 : svc 2000089 K-WF 2스텝  Check(m3) → Save(m2)
//   · 봉투 : DataBlock1  ★ 기본값(DataBlock2)로 보내면 OPENXML이 0행을 파싱해
//            쓰기가 일어나지 않은 채 성공처럼 커밋된다(조용한 무동작).
//   · 채번 : ExamSeq/ExamSerl은 Check SP가 채운다 → 웹은 0으로 보내고 input:'previous'로 넘긴다.
//   · 부작용: SMSData 0 / GroupWare 0 / 동적SQL 0 — 단일 테이블 evdm_TPDTDYexamReg 만 건드린다.
import { execQuerySp } from '../ksXml.mjs';
import { execWriteChainCfg } from '../ksXmlWrite.mjs';
import { enforceCustScope } from './scope.mjs';

export const EXAM_PGM_SEQ = 2000061;
export const EXAM_SERVICE_SEQ = 2000089;

/**
 * ★쓰기 게이트 이중화 — 코드 상수 AND env 가 모두 참일 때만 열린다.
 * env만으로는 절대 열 수 없다. 상수 flip은 `.206` 통제 PASS 후 **리뷰 커밋으로만**.
 * (sl-parts-auto·work-report 선례: env 단독 게이트는 사고 시 되돌릴 근거가 남지 않는다.)
 */
// [2026-07-29 통제 1차 ABORT — 재차단] `evdm_TPDTDYexamRegLog` INSERT 권한 부재로 Save 도중 실패.
// ★게다가 실패 시 롤백이 되지 않아 운영 DB에 1행이 남았다(관리 계정으로 수동 정리 완료).
// 재개 조건: ① 로그 테이블 권한 해결 ② 롤백 실패 원인 규명·수정 ③ 리뷰 커밋.
// 상세: docs/scm-web/probes/exam_reg_control_abort.md
const EXAM_WRITE_VERIFIED = false;

export function isExamWriteEnabled() {
  return EXAM_WRITE_VERIFIED && process.env.SCM_EXAM_WRITE_ENABLED === 'true';
}

export const EXAM_WRITE_CHAINS = {
  save: {
    serviceSeq: EXAM_SERVICE_SEQ,
    pgmSeq: EXAM_PGM_SEQ,
    blockName: 'DataBlock1', // ★SP가 소비하는 블록. 틀리면 조용히 0행.
    steps: [
      { sp: 'evdm_SPDTDYexamRegListCheck', input: 'original' },
      { sp: 'evdm_SPDTDYexamRegListSave', input: 'previous' }, // Check가 채번한 행을 받는다
    ],
  },
};

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/** 조회 봉투 7필드 (SP L43~L50 실측) */
export function buildExamQueryFields(filters) {
  const f = filters ?? {};
  return {
    DateFr: cleanYmd(f.dateFr),
    DateTo: cleanYmd(f.dateTo),
    ResDateFr: cleanYmd(f.resDateFr),
    ResDateTo: cleanYmd(f.resDateTo),
    CustName: cleanText(f.custName, 100),
    ItemName: cleanText(f.itemName, 100),
    ItemCheck: cleanNum(f.itemCheck), // 1 = 검사대상 품목만(_TPDBaseItemQCType.IsResQC=1)
  };
}

export function validateExamQueryFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '발주일자 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '발주일자 시작이 종료보다 늦습니다.';
  return null;
}

/** 수주 후보 조회 — CustSeq 출력이 있으므로 enforceCustScope 그대로 적용 */
export async function queryExamCandidates(pool, session, filters, scope) {
  const rows = await execQuerySp(pool, 'evdm_SPDTDYexamRegListQuery', buildExamQueryFields(filters), {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,
  });
  return enforceCustScope(rows, scope);
}

/**
 * 저장 행 구성 — 수주 4필드는 **선택한 조회 행에서 그대로** 온다(웹이 만들지 않는다).
 * ExamSeq/ExamSerl은 0(Check가 채번). NOT NULL 9개는 여기서 전부 채워져야 `.206`에서 실패하지 않는다.
 */
export function buildExamSaveRow(picked, form) {
  const p = picked ?? {};
  const f = form ?? {};
  const seq = Number(p.Seq);
  const custSeq = Number(p.CustSeq);
  const itemSeq = Number(p.ItemSeq);
  const poNo = cleanText(p.PONo, 50);
  if (!Number.isInteger(seq) || seq <= 0) throw new Error('선택한 수주 행의 Seq가 없습니다');
  if (!Number.isInteger(custSeq) || custSeq <= 0) throw new Error('선택한 수주 행의 CustSeq가 없습니다');
  if (!Number.isInteger(itemSeq) || itemSeq <= 0) throw new Error('선택한 수주 행의 ItemSeq가 없습니다');
  if (!poNo) throw new Error('선택한 수주 행의 PONo가 없습니다');

  const resDate = cleanYmd(f.resDate);
  if (!resDate) throw new Error('검사예정일(ResDate)을 YYYYMMDD로 입력하세요');
  // ExamNote/Remark는 NOT NULL — 빈 문자열은 허용되지만 null/undefined는 안 된다.
  return {
    WorkingTag: 'A',
    Seq: seq,
    PONo: poNo,
    CustSeq: custSeq,
    ItemSeq: itemSeq,
    ResDate: resDate,
    ReqDate: cleanYmd(f.reqDate), // 유일한 NULL 허용 컬럼
    ExamNote: cleanText(f.examNote, 500),
    Remark: cleanText(f.remark, 500),
    ExamSeq: 0, // ★Check SP가 MAX+1로 채운다
    ExamSerl: 0, // ★Check SP가 MAX+DataSeq로 채운다
  };
}

/**
 * 저장 실행 — 소유 선검증은 호출측(API)이 조회 결과로 끝낸 뒤에만 진입한다.
 * 게이트는 execWriteChainCfg에 주입(체인셋별 분리 — 교차오염 방지).
 */
export async function saveExamReg(pool, session, row) {
  return execWriteChainCfg(pool, EXAM_WRITE_CHAINS, 'save', [row],
    Number(session.userSeq) || 0,
    { gateFn: isExamWriteEnabled, gateLabel: 'SCM_EXAM_WRITE_ENABLED', logTag: 'scm-exam-write' });
}
