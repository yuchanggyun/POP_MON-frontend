// /bom-hub-buyreq — BOMHub 일괄품의 웹 조회 화면 (원본 FrmPDGroupStructureBuyReq_evdm, PgmSeq=2003497, 조회 전용).
// /bom-hub 자매 화면과의 핵심 차이: /bom-hub은 호기 1개 클릭→단일 PBOM 자동로드. 여기는 제품 다중선택(체크박스)→버튼으로 1회 집계 POST.
// 쓰기(Task 10)·점프(후속)는 이 태스크에서 비활성. 데이터는 오직 fetch(API 라우트)로만 유입 — 서버 전용 bomHubBuyReq.mjs를 직접 import 금지.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import styles from './BomHubBuyReq.module.css';
import FilterPanel from './FilterPanel';
import ProductGrid from './ProductGrid';
import BomGrid from './BomGrid';
import ColumnPicker from './ColumnPicker';
import Toolbar from './Toolbar';
import { DEFAULT_BOM_KEYS, DEFAULTS, normalizeFlag } from '../../lib/bomHubBuyReqCodes.mjs';

const VISIBLE_COLS_STORAGE_KEY = 'bomhub.buyreq.visibleCols.v1'; // /bom-hub의 v2 키와 구분
const DEFAULT_FILTERS = { poYn: false, isStop: false, poChk: false, poStatus: DEFAULTS.poStatus };

// U저장 전체행 병합 전송 정규화 — 조회 SP 산출값을 write API coerce 계약에 맞춘다(쓰기 경로 한정, 표시/조회 불변):
//  (1) 중복컬럼(dup): 조회 SP UNION이 같은 컬럼명을 두 번 SELECT하면 mssql이 값을 배열로 준다
//      (예: evdm_SPDPBOMChkQuery.SupplyInfo). coerce는 Array를 null→공백화하므로 마지막 스칼라로 접는다.
//  (2) 플래그: 조회 SP가 nchar 패딩('1 ')을 반환하면 coerce 엄격매치(v==='1')가 '0'으로 뒤집는다 → 편집 안 한
//      구매/생산 플래그가 조용히 꺼지는 데이터 손상. normalizeFlag로 '1'/'0' 정규화(체크박스 표시값과 동일 의미).
//      편집값은 이미 '1'/'0'이라 정규화해도 불변. 최종 DB결과는 데스크톱(원값→NCHAR temp)과 동일(넷제로).
const collapseDup = (v) => (Array.isArray(v) ? v[v.length - 1] : v);
function normalizeWriteRow(row, flagKeys) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[k] = collapseDup(v);
  for (const k of flagKeys) if (k in out) out[k] = normalizeFlag(out[k]) ? '1' : '0';
  return out;
}
const PROC_FLAG_KEYS = ['POYn', 'PDYn', 'MatYn', 'ConsignedMatYN', 'IsStop']; // write.ts procSave flag 필드
const ORDER_FLAG_KEYS = ['MRPYN']; // write.ts orderInfoSave flag 필드

const JUMP_POREQ_STORAGE_KEY = 'bomhub.buyreq.jump.poreq'; // Task 8 소비 계약 — sessionStorage 키
const JUMP_INVOICE_STORAGE_KEY = 'bomhub.buyreq.jump.invoice'; // 거래명세서 Task 6 소비 계약 — sessionStorage 키
const bomKey = (r) => `${r.BomOrderSeq}:${r.BomOrderSerl}`; // BomGrid.js의 동일 관례 재사용(Sel 선택 키)

export default function BomHubBuyReqPage() {
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(DEFAULTS.bizUnit); // 0 = 전체 (콤보에서 사업부문 선택)
  const [selectedSpec, setSelectedSpec] = useState(null);   // 선택된 사양구조 행 {BizUnit, SpecSeq, SpecName}
  const [orders, setOrders] = useState([]);                 // 제품/수주정보 목록
  const [selectedIds, setSelectedIds] = useState(() => new Set()); // 다중선택 Set<OrderInfoSeq> (불변 갱신)
  const [inOutCheckYN, setInOutCheckYN] = useState(DEFAULTS.inOutCheckYN === '1'); // '0'→false(출하완료제외 해제)
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [bomRows, setBomRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [meta, setMeta] = useState(null);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_BOM_KEYS); // 초기값=기본 컬럼(SSR-safe)
  const [writeEnabled, setWriteEnabled] = useState(false); // 쓰기 게이트(status API) — 기본 OFF
  const [userSeq, setUserSeq] = useState(0);               // 쓰기 담당자(양의 정수) — 툴바 입력
  const [busy, setBusy] = useState(false);                 // 쓰기 진행 중 중복 방지
  const [bomEdits, setBomEdits] = useState(() => new Map());   // procSave 편집 — 키 'BomOrderSeq:BomOrderSerl'
  const [orderEdits, setOrderEdits] = useState(() => new Map()); // orderInfoSave(U) 편집 — 키 OrderInfoSeq
  const [selKeys, setSelKeys] = useState(() => new Set());     // 구매요청 점프 선택 — 키 'BomOrderSeq:BomOrderSerl' (bomEdits와 동일 리셋 규율)
  const isFirstColsMount = useRef(true); // 마운트 직후 저장 effect가 복원 전 기본값으로 덮어쓰는 것 방지
  const bomReqSeq = useRef(0); // 집계 요청 시퀀스 토큰 — 늦게 도착한 이전 응답이 최신 상태를 덮어쓰는 레이스 방지
  const router = useRouter();

  // 표시 컬럼 복원 (localStorage — BOM_GRID_COLS에 없는 저장 키는 index.js가 아니라 ColumnPicker/BomGrid가 방어)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(VISIBLE_COLS_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (Array.isArray(arr) && arr.length > 0) setVisibleCols(arr);
    } catch { /* localStorage 접근 불가 시 기본값 유지 */ }
  }, []);

  // 표시 컬럼 저장 (마운트 직후 첫 실행은 skip해 위 복원 effect와의 레이스 방지)
  useEffect(() => {
    if (isFirstColsMount.current) { isFirstColsMount.current = false; return; }
    try { localStorage.setItem(VISIBLE_COLS_STORAGE_KEY, JSON.stringify(visibleCols)); } catch { /* ignore */ }
  }, [visibleCols]);

  // 하위 컨텍스트 전체 리셋 — 진행 중 집계 응답 무효화 + 다중선택/BOM 클리어 (사업부문·사양구조 변경 시)
  // 편집(bomEdits/orderEdits)은 재조회 시 stale이므로 함께 클리어(브리프 E: 재조회 넘어 편집 carry 금지).
  const resetDownstream = () => {
    bomReqSeq.current += 1;
    setSelectedIds(new Set());
    setBomRows(null);
    setMeta(null);
    setError(null);
    setLoading(false);
    setBomEdits(new Map());
    setOrderEdits(new Map());
    setSelKeys(new Set());
  };

  // 필터 변경 리셋 — 표시된 집계는 이전 필터값으로 계산되어 stale이므로 무효화+클리어. 단 제품 선택은 유지(사용자가 새 필터로 재조회).
  // BOM이 무효화되므로 그에 걸린 bomEdits도 클리어(orderEdits는 제품목록 유지되므로 보존).
  const invalidateBom = () => {
    bomReqSeq.current += 1;
    setBomRows(null);
    setMeta(null);
    setError(null);
    setLoading(false);
    setBomEdits(new Map());
    setSelKeys(new Set());
  };

  useEffect(() => {
    fetch('/api/bom-hub-buyreq/spec-structures')
      .then((r) => r.json())
      .then((j) => (j.ok ? setSpecs(j.data.rows) : setError(j.error)))
      .catch(() => setError('사양구조 조회 실패'));
    // 쓰기 게이트 상태 — 기본 OFF. 실패해도 조회 화면은 정상 동작(writeEnabled false 유지).
    fetch('/api/bom-hub-buyreq/status')
      .then((r) => r.json())
      .then((j) => { if (j.ok) setWriteEnabled(!!j.data.writeEnabled); })
      .catch(() => { /* status 실패 시 조회 전용 유지 */ });
  }, []);

  // 제품/수주정보 로드 — spec 행의 BizUnit을 사용(전체 모드에서도 정확). 컨텍스트 변경이므로 하위 전체 리셋.
  const loadOrders = useCallback((spec, inOut) => {
    resetDownstream();
    setOrders([]);
    fetch(`/api/bom-hub-buyreq/order-info?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}&inOutCheckYN=${inOut ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setOrders(j.data.rows) : setError(j.error)))
      .catch(() => setError('제품/수주정보 조회 실패'));
  }, []);

  // 자재생산BOM 집계 — 체크한 제품들을 한 번의 POST로. 응답은 최신 토큰만 반영(레이스 가드).
  const loadBom = useCallback((spec, checkedOrders, f) => {
    if (!spec || checkedOrders.length === 0) return;
    const seq = ++bomReqSeq.current;
    setLoading(true); setError(null);
    setBomEdits(new Map()); // 새 BOM 조회 → 이전 편집 폐기(stale 방지)
    setSelKeys(new Set());  // 새 BOM 조회 → 이전 Sel 선택도 stale(행 자체가 교체됨)
    fetch('/api/bom-hub-buyreq/bom', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bizUnit: spec.BizUnit,
        orders: checkedOrders.map((o) => ({
          specSeq: o.SpecSeq, modelSeq: o.ModelSeq, serialNo: o.SerialNo,
          orderInfoSeq: o.OrderInfoSeq, prodPlanSeq: o.ProdPlanSeq || 0,
        })),
        poYn: f.poYn, poStatus: f.poStatus, isStop: f.isStop, poChk: f.poChk,
      }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (seq !== bomReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) { setBomRows(j.data.rows); setMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => { if (seq !== bomReqSeq.current) return; setError('자재생산BOM 조회 실패'); })
      .finally(() => { if (seq !== bomReqSeq.current) return; setLoading(false); });
  }, []);

  const onBizUnit = (v) => { resetDownstream(); setBizUnit(v); setSelectedSpec(null); setOrders([]); };
  const onSpec = (spec) => { setSelectedSpec(spec); loadOrders(spec, inOutCheckYN); };
  const onInOut = (v) => { setInOutCheckYN(v); if (selectedSpec) loadOrders(selectedSpec, v); };
  // 필터 변경 — 이미 집계된 상태면 현재 선택 제품으로 즉시 자동 재집계(구매대상/진행상황/중단제외/누적조회 반영).
  // 아직 집계 전이면 무효화만(다음 [자재생산BOM조회]에 필터 반영). 재집계는 서버 @POYn/@IsStop/@POStatus로 처리(ERP 동일).
  const onFilters = (f) => {
    setFilters(f);
    const checked = orders.filter((o) => selectedIds.has(o.OrderInfoSeq));
    if (bomRows && selectedSpec && checked.length > 0) {
      loadBom(selectedSpec, checked, f);
    } else {
      invalidateBom();
    }
  };

  // 다중선택 토글 (불변 — 매 변경 새 Set)
  const onToggle = useCallback((orderInfoSeq) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderInfoSeq)) next.delete(orderInfoSeq); else next.add(orderInfoSeq);
      return next;
    });
  }, []);
  const onToggleAll = useCallback((checked) => {
    setSelectedIds(checked ? new Set(orders.map((o) => o.OrderInfoSeq)) : new Set());
  }, [orders]);

  // 툴바 조회(제품목록 재조회) / 자재생산PBOM조회(체크 제품 집계)
  const onQuery = () => { if (selectedSpec) loadOrders(selectedSpec, inOutCheckYN); };
  const onAggregate = () => {
    const checked = orders.filter((o) => selectedIds.has(o.OrderInfoSeq));
    loadBom(selectedSpec, checked, filters);
  };
  const anyShipped = orders.some((o) => selectedIds.has(o.OrderInfoSeq) && o.DvDate); // 출하완료 포함 안내

  // 편집 수집 (불변 Map 갱신) — BomGrid/ProductGrid의 인라인 편집 → index.js edits 맵
  const onBomEdit = useCallback((key, patch) => {
    setBomEdits((m) => { const n = new Map(m); n.set(key, { ...n.get(key), ...patch }); return n; });
  }, []);
  const onOrderEdit = useCallback((orderInfoSeq, patch) => {
    setOrderEdits((m) => { const n = new Map(m); n.set(orderInfoSeq, { ...n.get(orderInfoSeq), ...patch }); return n; });
  }, []);

  // Sel(품의점프) 선택 토글 — 불변 Set 갱신. BomGrid가 selEligible 자격 검증 후에만 호출.
  const onToggleSel = useCallback((key) => {
    setSelKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  // 구매요청 점프 — 읽기전용 화면 이동(쓰기 게이트 무관). 선택 키를 현재 bomRows와 매칭해
  // (재조회로 사라진 키는 제외) sessionStorage에 넘기고 /pu-poreq로 이동(Task 8이 소비).
  const onJumpPoReq = () => {
    if (selKeys.size === 0) return;
    if (!window.confirm(`구매요청 점프 (${selKeys.size}건)`)) return;
    const keys = (bomRows ?? [])
      .filter((r) => selKeys.has(bomKey(r)))
      .map((r) => ({ bomOrderSeq: r.BomOrderSeq, bomOrderSerl: r.BomOrderSerl }));
    if (keys.length === 0) return; // 선택 후 재조회로 행이 모두 사라진 경우 — 안전하게 중단
    try {
      sessionStorage.setItem(JUMP_POREQ_STORAGE_KEY, JSON.stringify({ keys, savedAt: Date.now() }));
    } catch {
      alert('세션 저장소 접근 실패로 구매요청 점프를 진행할 수 없습니다.');
      return;
    }
    router.push('/pu-poreq?from=bomhub-buyreq');
  };

  // 거래명세서 점프 — 구매요청 점프와 동일 규율(읽기전용 화면 이동, 쓰기 게이트 무관). 선택 키를
  // 현재 bomRows와 매칭해(재조회로 사라진 키는 제외) sessionStorage에 넘기고 /sl-invoice로 이동(Task 6이 소비).
  const onJumpInvoice = () => {
    if (selKeys.size === 0) return;
    if (!window.confirm(`거래명세서 점프 (${selKeys.size}건)`)) return;
    const keys = (bomRows ?? [])
      .filter((r) => selKeys.has(bomKey(r)))
      .map((r) => ({ bomOrderSeq: r.BomOrderSeq, bomOrderSerl: r.BomOrderSerl }));
    if (keys.length === 0) return; // 선택 후 재조회로 행이 모두 사라진 경우 — 안전하게 중단
    try {
      sessionStorage.setItem(JUMP_INVOICE_STORAGE_KEY, JSON.stringify({ keys, savedAt: Date.now() }));
    } catch {
      alert('세션 저장소 접근 실패로 거래명세서 점프를 진행할 수 없습니다.');
      return;
    }
    router.push('/sl-invoice?from=bomhub-buyreq');
  };

  const reloadOrderInfo =() => { if (selectedSpec) loadOrders(selectedSpec, inOutCheckYN); };

  // 쓰기 공통 실행기 — 성공 시 after() 재조회, 실패 시 SP Result(409 error) 그대로 표시. busy로 중복 차단.
  const doWrite = async (action, rows, after) => {
    if (!(Number.isInteger(userSeq) && userSeq > 0)) { alert('담당자(UserSeq)를 먼저 입력하세요.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/bom-hub-buyreq/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, userSeq, rows }),
      });
      const j = await res.json();
      if (!j.ok) { alert(`거부됨: ${j.error}`); return; }
      after();
    } catch {
      alert('쓰기 요청 실패 (네트워크/서버)');
    } finally {
      setBusy(false);
    }
  };

  const writeActions = {
    // 구매-생산여부저장 — 편집된 BOM 행(키 BomOrderSeq:BomOrderSerl + 편집필드). 저장 후 자재생산BOM 재집계.
    // 전체행 병합 전송(데스크톱 K-WF CopyDataBlock 재현): 현재 BOM 행 전체(102컬럼) 위에 편집을 덮어씀 →
    // procSave 화이트리스트 14종이 전부 현재값-또는-편집값을 실어, evdm_SPDPBOMProcSave의 무조건 SET A.col=B.col이
    // 편집 안 한 컬럼(PORemark/SupplyInfo/ProdItemNo 등)을 공백화하는 것을 차단(API 화이트리스트가 나머지 컬럼은 필터).
    onProcSave: () => {
      const bomByKey = new Map((bomRows ?? []).map((r) => [`${r.BomOrderSeq}:${r.BomOrderSerl}`, r]));
      const rows = [...bomEdits.entries()].map(([key, e]) => {
        const [seq, serl] = key.split(':');
        const merged = { ...(bomByKey.get(key) ?? {}), ...e, BomOrderSeq: Number(seq), BomOrderSerl: Number(serl) };
        return normalizeWriteRow(merged, PROC_FLAG_KEYS);
      });
      if (rows.length === 0) return;
      if (!window.confirm(`구매/생산 여부를 저장합니다 (${rows.length}건)\n저장 후 자재생산BOM이 재조회됩니다.`)) return;
      doWrite('procSave', rows, onAggregate);
    },
    // MRP자재집계실행 — 체크한 제품(호기) → {BizUnit, OrderInfoSeq}. 저장 후 재집계.
    onMrpItemSave: () => {
      const checked = orders.filter((o) => selectedIds.has(o.OrderInfoSeq));
      const rows = checked.map((o) => ({ BizUnit: selectedSpec?.BizUnit ?? o.BizUnit ?? 0, OrderInfoSeq: o.OrderInfoSeq }));
      if (rows.length === 0) return;
      if (!window.confirm(`MRP 자재집계를 실행합니다 (${rows.length}건)\n선택한 제품(호기)의 자재집계가 갱신됩니다.`)) return;
      doWrite('mrpItemSave', rows, onAggregate);
    },
    // 수주정보저장 — 편집된 수주 행(U). 전체행 병합 전송: 현재 제품/수주 행(queryOrderInfo 26필드) 위에 편집을 덮어씀 →
    // orderInfoSave 화이트리스트 26종이 전부 현재값-또는-편집값을 실어, EVDM_SPDSpecOrderInfoSave U-branch의
    // 무조건 SET A.col=B.col이 편집 안 한 컬럼(OrderInfo/Certi/Color/Chassis 등)을 공백화하는 것을 차단.
    onOrderInfoSave: () => {
      const orderById = new Map(orders.map((o) => [o.OrderInfoSeq, o]));
      const rows = [...orderEdits.entries()].map(([orderInfoSeq, e]) => {
        const merged = { ...(orderById.get(orderInfoSeq) ?? {}), ...e, WorkingTag: 'U', OrderInfoSeq: orderInfoSeq };
        return normalizeWriteRow(merged, ORDER_FLAG_KEYS);
      });
      if (rows.length === 0) return;
      if (!window.confirm(`수주정보를 저장합니다 (${rows.length}건)\n저장 후 제품/수주정보가 재조회됩니다.`)) return;
      doWrite('orderInfoSave', rows, reloadOrderInfo);
    },
  };

  return (
    <>
      <Head><title>BOMHub 조회 - 일괄품의</title></Head>
      <div className={styles.layout}>
        <div className={styles.leftPane}>
          <FilterPanel
            specs={specs} bizUnit={bizUnit} onBizUnit={onBizUnit}
            selectedSpec={selectedSpec} onSpec={onSpec}
            inOutCheckYN={inOutCheckYN} onInOutCheckYN={onInOut}
            filters={filters} onFilters={onFilters} />
          <ProductGrid
            orders={orders} selectedIds={selectedIds}
            onToggle={onToggle} onToggleAll={onToggleAll}
            writeEnabled={writeEnabled} orderEdits={orderEdits} onOrderEdit={onOrderEdit} />
        </div>

        <div className={styles.rightPane}>
          <Toolbar
            onQuery={onQuery} canQuery={!!selectedSpec}
            onAggregate={onAggregate} canAggregate={selectedIds.size > 0}
            loading={loading}
            writeEnabled={writeEnabled} userSeq={userSeq} onUserSeq={setUserSeq}
            actions={writeActions} dirty={{ bom: bomEdits.size, order: orderEdits.size }}
            mrpCount={selectedIds.size} busy={busy}
            selCount={selKeys.size} onJumpPoReq={onJumpPoReq} onJumpInvoice={onJumpInvoice} />
          {meta && bomRows && !loading && !error && (
            <div className={styles.metaLine}>
              총 {meta.rowCount.toLocaleString()}행 · 조회 {Math.round(meta.elapsedMs / 100) / 10}s · 선택 호기 {selectedIds.size}
              {anyShipped ? <span className={styles.shippedBadge}>출하 완료 제품 포함 (조회만 가능)</span> : null}
            </div>
          )}
          <BomGrid rows={bomRows} loading={loading} error={error} visibleCols={visibleCols}
            writeEnabled={writeEnabled} bomEdits={bomEdits} onBomEdit={onBomEdit}
            selKeys={selKeys} onToggleSel={onToggleSel} />
        </div>

        <ColumnPicker visibleCols={visibleCols} onChange={setVisibleCols} />
      </div>
    </>
  );
}
