// /pu-poreq — 구매요청입력(FrmPUORDPOReq, PgmSeq=1125) 웹 재현. 읽기 배선(Task 8).
// 두 진입 모드:
//  (1) 점프 수신: BOMHub 일괄품의(2003497)에서 Sel 체크 → sessionStorage 계약키로 넘어온 BOM 행 키를
//      POST /jump-query 로 라인 payload로 펼쳐 JumpGrid에 프리로드. sessionStorage는 1회성(사용 후 제거).
//  (2) 단독 조회: from 쿼리가 없거나 점프 데이터가 없으면 DocPanel(POReqSeq 단건 상세) 폴백.
// 쓰기(생성)는 Task 12에서 배선하되 게이트 OFF가 기본(POST는 403 GATE_OFF). 라이브 쓰기는 Task 13.
// 데이터/쓰기는 오직 fetch(API 라우트)로만 유입 — 서버 전용 puPoReq.mjs/ksXml*/db 직접 import 금지.
// 클라 번들 격리: 순수함수 모듈(puPoReqCodes.mjs)만 import 허용.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from './PuPoReq.module.css';
import Toolbar from './Toolbar';
import JumpGrid from './JumpGrid';
import DocPanel from './DocPanel';
import { toWriteItem, seedItemDefaults } from '../../lib/puPoReqCodes.mjs';

// 오늘 YYYYMMDD (요청일자 기본값) — 브라우저 로컬시각 기준(ReqDate는 nchar 8자리 문자열).
function todayYmd() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

// 요청 헤더 초기값 — probe §2.3 A-INSERT 소비필드(SMInOutType/UMPOReqType/ReqDate/DeptSeq/EmpSeq/Remark).
// IsPJT는 데스크톱 m12 재현으로 항상 '' 자동(입력 UI 없음). ReqDate만 오늘로 프리필, 나머지는 사용자 입력.
const INITIAL_HEADER = { ReqDate: '', SMInOutType: '', UMPOReqType: '', DeptSeq: '', EmpSeq: '', Remark: '' };

// buyreq index.js(onJumpPoReq)가 세팅하는 계약 키(권위 — Task 7 확정).
// 값 shape: { keys: [{ bomOrderSeq, bomOrderSerl }], savedAt } (camelCase).
const JUMP_POREQ_STORAGE_KEY = 'bomhub.buyreq.jump.poreq';

// sessionStorage 점프 payload → 유효 키 배열. 계약 위반(비JSON/빈 keys/양의 정수 아님)은 모두 null로 폴백 유도.
function parseJumpKeys(raw) {
  if (!raw) return null;
  let parsed;
  try { parsed = JSON.parse(raw); } catch { return null; }
  const keys = Array.isArray(parsed?.keys) ? parsed.keys : null;
  if (!keys || keys.length === 0) return null;
  const clean = keys
    .map((k) => ({ bomOrderSeq: Number(k?.bomOrderSeq), bomOrderSerl: Number(k?.bomOrderSerl) }))
    .filter((k) =>
      Number.isInteger(k.bomOrderSeq) && k.bomOrderSeq > 0 &&
      Number.isInteger(k.bomOrderSerl) && k.bomOrderSerl > 0);
  return clean.length > 0 ? clean : null;
}

export default function PuPoReqPage() {
  const [mode, setMode] = useState('doc');     // 'jump' | 'doc' — SSR 기본은 doc(단독). 마운트 후 점프 조건 충족 시 jump로 전환.
  const [jumpRows, setJumpRows] = useState(null);
  const [jumpMeta, setJumpMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);  // 점프 폴백 안내 배너
  const [writeEnabled, setWriteEnabled] = useState(false); // 쓰기 게이트(status API) — 기본 OFF
  const [userSeq, setUserSeq] = useState(0);   // 쓰기 실행 담당자(LastUserSeq, 양의 정수) — 툴바 입력
  const [busy, setBusy] = useState(false);     // 생성 진행 중 중복 클릭 방지
  const [header, setHeader] = useState(INITIAL_HEADER); // 요청 헤더 폼(점프 모드) — write API header로 전송
  const [itemEdits, setItemEdits] = useState(() => new Map()); // 라인 인라인 편집 — 키=점프행 인덱스, editable 필드만
  const [docAutoSeq, setDocAutoSeq] = useState(null);  // 생성 성공 후 DocPanel 자동 조회 seq(라이브 검증 겸함)
  const jumpReqSeq = useRef(0);                 // 점프조회 요청 토큰 — 늦은 응답 폐기(buyreq 레이스 가드 패턴)
  const jumpHandled = useRef(false);            // 점프 판별 1회성 가드(effect 재실행/StrictMode 이중호출 방어)
  const router = useRouter();

  // 쓰기 게이트 상태 — 1회 fetch. 실패해도 조회 화면은 정상 동작(writeEnabled false 유지).
  // ReqDate 오늘 프리필도 여기서(클라 마운트 후 — SSR 하이드레이션 불일치 방지).
  useEffect(() => {
    setHeader((h) => (h.ReqDate ? h : { ...h, ReqDate: todayYmd() }));
    fetch('/api/pu-poreq/status')
      .then((r) => r.json())
      .then((j) => { if (j.ok) setWriteEnabled(!!j.data.writeEnabled); })
      .catch(() => { /* status 실패 시 조회 전용 유지 */ });
  }, []);

  // 점프 모드 판별 — router.isReady(쿼리 파싱 완료) 후 1회.
  // from=bomhub-buyreq + sessionStorage 계약키 유효 → 점프 모드(프리로드). 아니면 단독 모드 유지(+안내 배너).
  useEffect(() => {
    if (!router.isReady || jumpHandled.current) return;
    jumpHandled.current = true;
    if (router.query.from !== 'bomhub-buyreq') return; // from 없음 → 단독 모드 그대로(배너 없음)

    let raw = null;
    try { raw = sessionStorage.getItem(JUMP_POREQ_STORAGE_KEY); } catch { raw = null; }
    // 1회성 소비 — 유효/무효 상관없이 제거(뒤로가기·새로고침 재트리거 방지).
    try { sessionStorage.removeItem(JUMP_POREQ_STORAGE_KEY); } catch { /* ignore */ }

    const keys = parseJumpKeys(raw);
    if (!keys) {
      setBanner('점프 데이터가 없습니다 — buyreq에서 Sel 체크 후 진입하세요. (단독 조회 모드로 전환)');
      return; // 단독 모드 폴백
    }

    setMode('jump');
    const seq = ++jumpReqSeq.current;
    setLoading(true); setError(null);
    fetch('/api/pu-poreq/jump-query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== jumpReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        // 새 점프 행 → 이전 편집 폐기(stale 방지 — 재점프/모드 전환 리셋 규율). 성공 시엔 빈 Map 대신
        // 라인 조달구분(SMInOutType) 기본값 시드로 교체한다(Task 22): 점프 SP가 이 NOT NULL 값을
        // 방출하지 않아 UI가 유일 공급원이다. 시드는 JumpGrid 드롭다운에 그대로 보이므로(조용한
        // 기본값 아님) 사용자가 저장 전 라인별로 확인·변경할 수 있다. 근거 probe §13.
        if (j.ok) { setItemEdits(seedItemDefaults(j.data.rows)); setJumpRows(j.data.rows); setJumpMeta(j.meta); }
        else { setItemEdits(new Map()); setError(j.error); }
      })
      .catch(() => { if (seq !== jumpReqSeq.current) return; setError('점프조회 실패'); })
      .finally(() => { if (seq !== jumpReqSeq.current) return; setLoading(false); });
  }, [router.isReady, router.query.from]);

  const jumpCount = jumpMeta?.rowCount ?? (jumpRows?.length ?? 0);
  const jumpRowCount = jumpRows?.length ?? 0;

  // 헤더 폼 필드 변경(불변)
  const onHeaderField = (field, value) => setHeader((h) => ({ ...h, [field]: value }));

  // 라인 인라인 편집 수집(불변 Map) — 키=점프행 인덱스, editable 필드만. JumpGrid → 부모.
  const onItemEdit = useCallback((rowIdx, field, value) => {
    setItemEdits((m) => { const n = new Map(m); n.set(rowIdx, { ...n.get(rowIdx), [field]: value }); return n; });
  }, []);

  // 생성 실행기 — 게이트 OFF(writeEnabled)면 진입 불가(버튼도 disabled). userSeq>0·점프행>0 가드.
  // 라인 = 점프행 전체 위에 편집 병합 → toWriteItem(화이트리스트 37 + STD→Std 매핑)으로 정규화.
  // 성공: alert + 점프 그리드 클리어 + DocPanel 전환하여 생성 문서 자동 조회(라이브 검증 겸함).
  const doCreate = async () => {
    if (!writeEnabled || busy) return;            // 게이트 OFF/처리중 방어(버튼 disabled와 이중 가드)
    const uid = Math.floor(Number(userSeq));
    if (!(Number.isInteger(uid) && uid > 0)) { alert('담당자(UserSeq)를 먼저 입력하세요.'); return; }
    const rows = jumpRows ?? [];
    if (rows.length === 0) { alert('생성할 점프 라인이 없습니다.'); return; }
    // 필수 헤더 검증 — write API required(SMInOutType/ReqDate/DeptSeq/EmpSeq)를 클라에서 선차단.
    const reqDate = String(header.ReqDate ?? '').trim();
    const deptSeq = Math.floor(Number(header.DeptSeq));
    const empSeq = Math.floor(Number(header.EmpSeq));
    const smInOut = Math.floor(Number(header.SMInOutType));
    if (!/^\d{8}$/.test(reqDate)) { alert('요청일자(ReqDate)를 YYYYMMDD 8자리로 입력하세요.'); return; }
    if (!(deptSeq > 0)) { alert('요청부서(DeptSeq)를 입력하세요.'); return; }
    if (!(empSeq > 0)) { alert('요청담당자(EmpSeq)를 입력하세요.'); return; }
    if (!(smInOut > 0)) { alert('구분(SMInOutType)을 입력하세요.'); return; }
    if (!window.confirm(`구매요청을 생성합니다 (라인 ${rows.length}건)`)) return;

    const umType = String(header.UMPOReqType ?? '').trim();
    const headerBody = {
      SMInOutType: smInOut,
      UMPOReqType: umType === '' ? '' : (Math.floor(Number(umType)) || ''),
      ReqDate: reqDate,
      DeptSeq: deptSeq,
      EmpSeq: empSeq,
      Remark: header.Remark ?? '',
      IsPJT: '', // 데스크톱 m12 재현 — 프로젝트여부 자동 공백(입력 UI 없음)
    };
    const items = rows.map((r, i) => toWriteItem({ ...r, ...(itemEdits.get(i) ?? {}) }));

    setBusy(true);
    try {
      const resp = await fetch('/api/pu-poreq/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ header: headerBody, items, userSeq: uid }),
      });
      const j = await resp.json();
      if (!j.ok) { alert(`생성 실패: ${j.error}`); return; } // 403 GATE_OFF/409 SP_REJECTED/400 모두 여기로
      alert(`생성 완료: ${j.poReqNo} (${j.poReqSeq})`);
      setItemEdits(new Map());
      setJumpRows([]);              // 점프 그리드 클리어(생성 완료 표식)
      setMode('doc');               // DocPanel 전환
      setDocAutoSeq(j.poReqSeq);    // 생성 문서 자동 조회(GET /doc — queryPoReqDoc 라이브 검증 겸함)
    } catch {
      alert('생성 요청 실패 (네트워크/서버)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head><title>구매요청 - 점프 수신/단건 조회</title></Head>
      <div className={styles.layout}>
        <Toolbar
          mode={mode} jumpCount={jumpCount} writeEnabled={writeEnabled} loading={loading}
          userSeq={userSeq} onUserSeq={setUserSeq} busy={busy}
          rowCount={jumpRowCount} onCreate={doCreate} />
        {banner && <div className={styles.banner}>{banner}</div>}
        {mode === 'jump' && (
          <div className={styles.headerForm}>
            <span className={styles.headerFormTitle}>요청 헤더</span>
            <label className={styles.hf}>요청일자
              <input type="text" inputMode="numeric" maxLength={8} value={header.ReqDate}
                     placeholder="YYYYMMDD" disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('ReqDate', e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className={styles.hf}>구분(SMInOutType)
              <input type="number" min="1" step="1" value={header.SMInOutType} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('SMInOutType', e.target.value)} />
            </label>
            <label className={styles.hf}>요청부서(DeptSeq)
              <input type="number" min="1" step="1" value={header.DeptSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('DeptSeq', e.target.value)} />
            </label>
            <label className={styles.hf}>담당자(EmpSeq)
              <input type="number" min="1" step="1" value={header.EmpSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('EmpSeq', e.target.value)} />
            </label>
            <label className={styles.hf}>요청구분(UMPOReqType)
              <input type="number" min="0" step="1" value={header.UMPOReqType} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('UMPOReqType', e.target.value)} />
            </label>
            <label className={`${styles.hf} ${styles.hfWide}`}>비고
              <input type="text" maxLength={500} value={header.Remark} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('Remark', e.target.value)} />
            </label>
          </div>
        )}
        {mode === 'jump'
          ? <JumpGrid rows={jumpRows} meta={jumpMeta} loading={loading} error={error}
                      writeEnabled={writeEnabled} itemEdits={itemEdits} onEdit={onItemEdit} />
          : <DocPanel autoSeq={docAutoSeq} />}
      </div>
    </>
  );
}
