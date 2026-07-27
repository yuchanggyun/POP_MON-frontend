// /scm/osp-service-fees — 외주용역비 전표 현황(SCM)_EVDM(2002726) 웹 전환.
// 웹 사본 SP EVDM_SPDSFCOutsourcingListQuery_WEB (원본 + CustSeq 출력 1컬럼).
//
// ★이 화면은 스코핑이 C형: SP가 @UserSeq → _TDAEmpOutContract 로 @LoginCustSeq를
// 서버측 산정해 외부사용자를 자기 거래처로 강제한다(실측: 협력사 803계정 전원
// IsInEmp=0, 요청 OutCustSeq를 무엇으로 보내도 자기 것만). 따라서
// **@UserSeq 세션 전달이 기능의 전제**다 — 미전달(0)이면 @LoginCustSeq가 NULL이 되어 0행.
import { execQuerySp } from '../ksXml.mjs';
import { enforceCustScope } from './scope.mjs';

const YMD = /^\d{8}$/;
const NUM = /^\d+$/;
const cleanText = (v, max = 100) => (typeof v === 'string' ? v.slice(0, max) : '');
const cleanYmd = (v) => (typeof v === 'string' && YMD.test(v) ? v : '');
const cleanNum = (v) => (typeof v === 'string' && NUM.test(v) ? v : '');

/** 봉투 8필드 (probe 육안 실측). 거래처 필드명은 CustSeq가 아니라 OutCustSeq다. */
export function buildOspFeeFields(filters, scope) {
  const f = filters ?? {};
  return {
    FactUnit: cleanNum(f.factUnit),
    WorkDate: cleanYmd(f.dateFr),
    WorkDateTo: cleanYmd(f.dateTo),
    DeptName: cleanText(f.deptName),
    GoodItemName: cleanText(f.goodItemName, 200),
    GoodItemNo: cleanText(f.goodItemNo),
    // 사내는 이 값으로 거래처 필터, 협력사는 SP가 무시하고 세션값으로 강제한다.
    // 어느 쪽이든 클라이언트 요청값이 아니라 scope 산출값만 싣는다.
    OutCustSeq: scope.custSeq,
    ProcName: cleanText(f.procName),
  };
}

/** 날짜 필수 — 다른 SCM 화면과 동일 방침(전기간 스캔 차단) */
export function validateOspFeeFilters(filters) {
  const f = filters ?? {};
  if (!cleanYmd(f.dateFr) || !cleanYmd(f.dateTo)) return '작업일자 시작/종료를 YYYYMMDD로 입력하세요.';
  if (cleanYmd(f.dateFr) > cleanYmd(f.dateTo)) return '작업일자 시작이 종료보다 늦습니다.';
  return null;
}

export async function queryOspServiceFees(pool, session, filters, scope) {
  const fields = buildOspFeeFields(filters, scope);
  const rows = await execQuerySp(pool, 'EVDM_SPDSFCOutsourcingListQuery_WEB', fields, {
    companySeq: Number(session.companySeq) || 1,
    userSeq: Number(session.userSeq) || 0,   // ★필수 — 0이면 SP가 0행을 반환한다
  });
  return enforceCustScope(rows, scope);
}
