// /sl-invoice — 거래명세서입력_evdm(PgmSeq=2002821) 웹 재현. 읽기 배선(Task 6) + 쓰기 배선(Task 9).
// 두 진입 모드:
//  (1) 점프 수신: BOMHub 일괄품의(2003497)에서 Sel 체크 → sessionStorage 계약키로 넘어온 BOM 행 키를
//      POST /jump-query 로 라인 payload로 펼쳐 JumpGrid에 프리로드. sessionStorage는 1회성(사용 후 제거).
//  (2) 단독 조회: from 쿼리가 없거나 점프 데이터가 없으면 DocPanel(InvoiceSeq 단건 상세) 폴백.
// 쓰기(생성)는 Task 9에서 배선하되 게이트 OFF가 기본(POST는 403 GATE_OFF). 라이브 쓰기는 Task 11~12.
// 데이터/쓰기는 오직 fetch(API 라우트)로만 유입 — 서버 전용 slInvoice.mjs/ksXml*/db 직접 import 금지.
// 클라 번들 격리: 순수함수 모듈(slInvoiceCodes.mjs)만 import 허용.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from './SlInvoice.module.css';
import Toolbar from './Toolbar';
import JumpGrid from './JumpGrid';
import DocPanel from './DocPanel';
import {
  toWriteItem, seedItemDefaults, evaluatePrecheck, isEtcOutKindGuardViolated,
} from '../../lib/slInvoiceCodes.mjs';

// 오늘 YYYYMMDD (명세서일자 기본값) — 브라우저 로컬시각 기준(InvoiceDate는 nchar 8자리 문자열).
function todayYmd() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}${mm}${dd}`;
}

// 명세서 헤더 초기값 — probe §2.1 실측상 헤더 NOT NULL required는 0이나, 저장/사전통제에 실무상
// 필요한 필드를 폼으로 노출한다. InvoiceDate만 오늘로 프리필(마운트 후), 나머지는 사용자 입력.
// ⚠ CurrSeq: 점프 SP(evdm_SPDPBOMInvoiceItemJumpQuery)는 헤더 통화를 방출하지 않는다(라인 전용) →
//    프리필 불가, 사용자 입력이 유일 공급원. 최저단가 사전통제의 MinPrice JOIN 키라 반드시 전달해야 한다.
const INITIAL_HEADER = { InvoiceDate: '', BizUnit: '', CurrSeq: '', CustSeq: '', DeptSeq: '', EmpSeq: '' };

// buyreq index.js(onJumpInvoice)가 세팅하는 계약 키(권위 — Task 5 확정).
// 값 shape: { keys: [{ bomOrderSeq, bomOrderSerl }], savedAt } (camelCase — pu-poreq와 동일 규약).
const JUMP_INVOICE_STORAGE_KEY = 'bomhub.buyreq.jump.invoice';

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

export default function SlInvoicePage() {
  const [mode, setMode] = useState('doc');     // 'jump' | 'doc' — SSR 기본은 doc(단독). 마운트 후 점프 조건 충족 시 jump로 전환.
  const [jumpRows, setJumpRows] = useState(null);
  const [jumpMeta, setJumpMeta] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);  // 점프 폴백 안내 배너
  const [writeEnabled, setWriteEnabled] = useState(false); // 쓰기 게이트(status API) — 기본 OFF
  const [userSeq, setUserSeq] = useState(0);   // 쓰기 실행 담당자(LastUserSeq, 양의 정수) — 툴바 입력
  const [busy, setBusy] = useState(false);     // 생성 진행 중 중복 클릭 방지(사전통제~write 전 구간)
  const [header, setHeader] = useState(INITIAL_HEADER); // 명세서 헤더 폼(점프 모드) — precheck/write header로 전송
  const [itemEdits, setItemEdits] = useState(() => new Map()); // 라인 인라인 편집 — 키=점프행 인덱스, editable 필드만
  const [docAutoSeq, setDocAutoSeq] = useState(null);  // 생성 성공 후 DocPanel 자동 조회 seq(라이브 검증 겸함)
  const jumpReqSeq = useRef(0);                 // 점프조회 요청 토큰 — 늦은 응답 폐기(pu-poreq 레이스 가드 패턴)
  const jumpHandled = useRef(false);            // 점프 판별 1회성 가드(effect 재실행/StrictMode 이중호출 방어)
  const router = useRouter();

  // 쓰기 게이트 상태 — 1회 fetch. 실패해도 조회 화면은 정상 동작(writeEnabled false 유지).
  // InvoiceDate 오늘 프리필도 여기서(클라 마운트 후 — SSR 하이드레이션 불일치 방지).
  useEffect(() => {
    setHeader((h) => (h.InvoiceDate ? h : { ...h, InvoiceDate: todayYmd() }));
    fetch('/api/sl-invoice/status')
      .then((r) => r.json())
      .then((j) => { if (j.ok) setWriteEnabled(!!j.data.writeEnabled); })
      .catch(() => { /* status 실패 시 조회 전용 유지 */ });
  }, []);

  // 점프 모드 판별 — router.isReady(쿼리 파싱 완료) 후 1회.
  // from=bomhub-buyreq + sessionStorage 계약키 유효 → 점프 모드(프리로드). 아니면 단독 모드 유지(+안내 배너).
  // sessionStorage 접근은 전부 이 effect 안에서만 — 모듈 최상단/렌더 중 접근은 SSR 크래시.
  useEffect(() => {
    if (!router.isReady || jumpHandled.current) return;
    jumpHandled.current = true;
    if (router.query.from !== 'bomhub-buyreq') return; // from 없음 → 단독 모드 그대로(배너 없음)

    let raw = null;
    try { raw = sessionStorage.getItem(JUMP_INVOICE_STORAGE_KEY); } catch { raw = null; }
    // 1회성 소비 — 유효/무효 상관없이 즉시 제거(뒤로가기·새로고침 재트리거 방지).
    try { sessionStorage.removeItem(JUMP_INVOICE_STORAGE_KEY); } catch { /* ignore */ }

    const keys = parseJumpKeys(raw);
    if (!keys) {
      setBanner('점프 데이터가 없습니다 — buyreq에서 Sel 체크 후 진입하세요. (단독 조회 모드로 전환)');
      return; // 단독 모드 폴백 — 크래시 금지
    }

    setMode('jump');
    const seq = ++jumpReqSeq.current;
    setLoading(true); setError(null);
    fetch('/api/sl-invoice/jump-query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keys }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== jumpReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        // 새 점프 행 → 이전 편집 폐기(stale 방지 — 재점프/모드 전환 리셋 규율). 성공 시엔 빈 Map 대신
        // 라인 기타출고구분(UMEtcOutKind) 기본값 시드로 교체한다(§4): 점프 SP가 이 NOT NULL 값을
        // 방출하지 않아 UI가 유일 공급원이다. 시드는 JumpGrid 드롭다운에 그대로 보이므로(조용한
        // 기본값 아님) 사용자가 저장 전 라인별로 확인·변경할 수 있다.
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

  // 생성 실행기 — 스펙 §8 A안(2026-07-16 실측 정정 반영). 게이트 OFF(writeEnabled)면 진입 불가(버튼 disabled).
  //   ① ex1 가드(라인0 + isEtcOutKindGuardViolated) → ② 여신 사전통제 → ③ 최저단가 사전통제 → ④ 확인 → ⑤ write.
  // ★★ ②③ 1차 게이트는 반드시 isOverCredit/isMinPrice(불리언). procType은 그게 true일 때의 강도로만.
  //   evaluatePrecheck가 이 함정을 순수함수로 못박는다 — 정상 건(procType=1086003이 방출돼도) 오차단 금지.
  const doCreate = async () => {
    if (!writeEnabled || busy) return;            // 게이트 OFF/처리중 방어(버튼 disabled와 이중 가드)
    const uid = Math.floor(Number(userSeq));
    if (!(Number.isInteger(uid) && uid > 0)) { alert('담당자(UserSeq)를 먼저 입력하세요.'); return; }
    const rows = jumpRows ?? [];
    if (rows.length === 0) { alert('생성할 점프 라인이 없습니다.'); return; }

    // 라인 편집 병합본(판정/전송 공용) — 원본 불변.
    const merged = rows.map((r, i) => ({ ...r, ...(itemEdits.get(i) ?? {}) }));

    // ① ex1 가드 — 데스크톱 m3 ex1 Lua 재현(§4.2): 판매금액(CurAmt)==0 인데 기타출고구분(UMEtcOutKind)==0 이면 중단.
    if (merged.some((row) => isEtcOutKindGuardViolated(row))) {
      alert('판매금액이 0인 건이 기타출고 구분이 없습니다.');
      return;
    }

    // 헤더 검증 — 사전통제(여신/최저단가)에 필요한 핵심 필드. probe §2.1상 서버 required는 0이나,
    // 통제가 유효하려면 BizUnit/CustSeq/CurrSeq/InvoiceDate가 있어야 한다(CurrSeq는 MinPrice JOIN 키).
    const invoiceDate = String(header.InvoiceDate ?? '').trim();
    const bizUnit = Math.floor(Number(header.BizUnit));
    const currSeq = Math.floor(Number(header.CurrSeq));
    const custSeq = Math.floor(Number(header.CustSeq));
    const deptSeq = Math.floor(Number(header.DeptSeq));
    const empSeq = Math.floor(Number(header.EmpSeq));
    if (!/^\d{8}$/.test(invoiceDate)) { alert('명세서일자(InvoiceDate)를 YYYYMMDD 8자리로 입력하세요.'); return; }
    if (!(bizUnit > 0)) { alert('사업장(BizUnit)을 입력하세요.'); return; }
    if (!(currSeq > 0)) { alert('통화(CurrSeq)를 입력하세요. (최저단가 통제의 JOIN 키)'); return; }
    if (!(custSeq > 0)) { alert('거래처(CustSeq)를 입력하세요.'); return; }
    if (!(empSeq > 0)) { alert('담당자를 선택하세요'); return; } // ord8 창고담당자 통제 활성게이트 무장 — EmpSeq=0이면 통제 조용히 OFF

    // 헤더/라인 전송 shape — 화이트리스트 coerce는 write API가 재수행(fresh-out). 여기선 정수화만.
    const headerBody = { BizUnit: bizUnit, InvoiceDate: invoiceDate, CurrSeq: currSeq, CustSeq: custSeq };
    if (deptSeq > 0) headerBody.DeptSeq = deptSeq;
    if (empSeq > 0) headerBody.EmpSeq = empSeq;
    const items = merged.map((r) => toWriteItem(r));
    const totalAmt = merged.reduce((s, r) => s + (Number(r.CurAmt) || 0), 0);

    setBusy(true);
    try {
      // ② 여신 사전통제 — isOverCredit(1차) → procType(강도).
      const cResp = await fetch('/api/sl-invoice/precheck', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'credit', header: headerBody, totalAmt }),
      });
      const cj = await cResp.json();
      if (!cj.ok) { alert(`여신 사전통제 실패: ${cj.error}`); return; }
      const cv = evaluatePrecheck(cj.data.isOverCredit, cj.data.procType);
      if (cv === 'block') { alert('여신한도 초과 — 저장이 차단되었습니다.'); return; }
      if (cv === 'warn' && !window.confirm('여신한도 경고 — 계속 진행하시겠습니까?')) return;

      // ③ 최저단가 사전통제 — isMinPrice(1차) → procType(강도). ★ currSeq(헤더 통화)=MinPrice JOIN 키 필수.
      //   통제 전 회사 OFF면 isMinPrice/procType 모두 null → evaluatePrecheck가 'pass'로 처리(정상).
      const mResp = await fetch('/api/sl-invoice/precheck', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'minprice', items, currSeq, sourceSeq: 0 }), // 신규(미채번) → sourceSeq 0
      });
      const mj = await mResp.json();
      if (!mj.ok) { alert(`최저단가 사전통제 실패: ${mj.error}`); return; }
      const mv = evaluatePrecheck(mj.data.isMinPrice, mj.data.procType);
      if (mv === 'block') { alert('최저판매가 미달 — 저장이 차단되었습니다.'); return; }
      if (mv === 'warn' && !window.confirm('최저판매가 경고 — 계속 진행하시겠습니까?')) return;

      // ④ 최종 확인 → ⑤ 생성.
      if (!window.confirm(`거래명세서를 생성합니다 (라인 ${merged.length}건)`)) return;
      const wResp = await fetch('/api/sl-invoice/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ header: headerBody, items, userSeq: uid }),
      });
      const j = await wResp.json();
      if (!j.ok) { alert(`생성 실패: ${j.error}`); return; } // 403 GATE_OFF/409 SP_REJECTED/400 모두 여기로
      alert(`생성 완료: ${j.invoiceNo} (${j.invoiceSeq})`);
      setItemEdits(new Map());
      setJumpRows([]);              // 점프 그리드 클리어(생성 완료 표식)
      setMode('doc');               // DocPanel 전환
      setDocAutoSeq(j.invoiceSeq);  // 생성 문서 자동 조회(GET /doc — queryInvoiceDoc 라이브 검증 겸함)
    } catch {
      alert('생성 요청 실패 (네트워크/서버)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Head><title>거래명세서 - 점프 수신/단건 조회</title></Head>
      <div className={styles.layout}>
        <Toolbar
          mode={mode} jumpCount={jumpCount} writeEnabled={writeEnabled} loading={loading}
          userSeq={userSeq} onUserSeq={setUserSeq} busy={busy}
          rowCount={jumpRowCount} onCreate={doCreate}
          headerEmpSeq={Math.floor(Number(header.EmpSeq)) || 0} />
        {banner && <div className={styles.banner}>{banner}</div>}
        {mode === 'jump' && (
          <div className={styles.headerForm}>
            <span className={styles.headerFormTitle}>명세서 헤더</span>
            <label className={styles.hf}>명세서일자(InvoiceDate)
              <input type="text" inputMode="numeric" maxLength={8} value={header.InvoiceDate}
                     placeholder="YYYYMMDD" disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('InvoiceDate', e.target.value.replace(/\D/g, ''))} />
            </label>
            <label className={styles.hf}>사업장(BizUnit)
              <input type="number" min="1" step="1" value={header.BizUnit} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('BizUnit', e.target.value)} />
            </label>
            <label className={styles.hf}>통화(CurrSeq)
              <input type="number" min="1" step="1" value={header.CurrSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('CurrSeq', e.target.value)} />
            </label>
            <label className={styles.hf}>거래처(CustSeq)
              <input type="number" min="1" step="1" value={header.CustSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('CustSeq', e.target.value)} />
            </label>
            <label className={styles.hf}>부서(DeptSeq)
              <input type="number" min="1" step="1" value={header.DeptSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('DeptSeq', e.target.value)} />
            </label>
            <label className={styles.hf}>담당자(EmpSeq)
              <input type="number" min="1" step="1" value={header.EmpSeq} disabled={!writeEnabled}
                     onChange={(e) => onHeaderField('EmpSeq', e.target.value)} />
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
