// /pu-poreq — 구매요청입력(FrmPUORDPOReq, PgmSeq=1125) 웹 재현. 읽기 배선(Task 8).
// 두 진입 모드:
//  (1) 점프 수신: BOMHub 일괄품의(2003497)에서 Sel 체크 → sessionStorage 계약키로 넘어온 BOM 행 키를
//      POST /jump-query 로 라인 payload로 펼쳐 JumpGrid에 프리로드. sessionStorage는 1회성(사용 후 제거).
//  (2) 단독 조회: from 쿼리가 없거나 점프 데이터가 없으면 DocPanel(POReqSeq 단건 상세) 폴백.
// 쓰기(저장)는 Task 12까지 비활성 — 저장 버튼은 렌더하되 disabled. 데이터는 오직 fetch(API 라우트)로만 유입
// (서버 전용 puPoReq.mjs/ksXml*/db 직접 import 금지 — 클라 번들 규칙).
import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from './PuPoReq.module.css';
import Toolbar from './Toolbar';
import JumpGrid from './JumpGrid';
import DocPanel from './DocPanel';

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
  const jumpReqSeq = useRef(0);                 // 점프조회 요청 토큰 — 늦은 응답 폐기(buyreq 레이스 가드 패턴)
  const jumpHandled = useRef(false);            // 점프 판별 1회성 가드(effect 재실행/StrictMode 이중호출 방어)
  const router = useRouter();

  // 쓰기 게이트 상태 — 1회 fetch. 실패해도 조회 화면은 정상 동작(writeEnabled false 유지).
  useEffect(() => {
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
        if (j.ok) { setJumpRows(j.data.rows); setJumpMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => { if (seq !== jumpReqSeq.current) return; setError('점프조회 실패'); })
      .finally(() => { if (seq !== jumpReqSeq.current) return; setLoading(false); });
  }, [router.isReady, router.query.from]);

  const jumpCount = jumpMeta?.rowCount ?? (jumpRows?.length ?? 0);

  return (
    <>
      <Head><title>구매요청 - 점프 수신/단건 조회</title></Head>
      <div className={styles.layout}>
        <Toolbar mode={mode} jumpCount={jumpCount} writeEnabled={writeEnabled} loading={loading} />
        {banner && <div className={styles.banner}>{banner}</div>}
        {mode === 'jump'
          ? <JumpGrid rows={jumpRows} meta={jumpMeta} loading={loading} error={error} />
          : <DocPanel />}
      </div>
    </>
  );
}
