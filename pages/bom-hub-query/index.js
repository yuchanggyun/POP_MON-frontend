// /bom-hub-query — BOMHub 조회(일반/CP/클램프) 통합 웹 화면. 원본 /bom-hub(호기별) 복사·확장.
// Phase 3 STEP 0 확정 드릴: 사양(SpecSeq) → 주문(OrderInfoSeq, 기존 order-info 재사용, 필수) →
// 관리그룹(SpecSerl, Evdm_TPDSpecD 신규) → PBOM. 근거: lib/__smoke__/bomHubQueryPhase3DrillModel.probe.mjs
// (2026-07-27) — OrderInfoSeq=0 호출 시 0행(주문 무관 뷰 불가), 실 OrderInfoSeq+정합 SpecSerl 조합만 데이터 반환.
// 사업부 셀렉터는 3종(일반/CP/클램프) 전부 활성 — DIVISION_SP[key].pending 파생(cfg 없음|sp 없음|pending true)이라
// 준비중 상태가 새로 생겨도 자동으로 반영된다. 클램프·일반은 web-copy 전략(strategy==='web-copy')이라
// "이미 생성된 PBOM만 표시"(자동 생성 없음) 배너를 노출한다.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubQuery.module.css';
import { DivisionBar, LeftPane } from './FilterPanel';
import BomGrid from './BomGrid';
import ColumnPicker from './ColumnPicker';
import RowDetailModal from './RowDetailModal';
import { PBOM_GRID_COLS, DEFAULT_GRID_KEYS, DIVISION_SP } from '../../lib/bomHubQueryCodes.mjs';

const VISIBLE_COLS_STORAGE_KEY = 'bomhubquery.visibleCols.v1'; // bom-hub의 v2 키와 별도(충돌 방지)

export default function BomHubQueryPage() {
  const [division, setDivision] = useState('cp'); // 현재 유일하게 웹 호출 가능한 분할
  const [specs, setSpecs] = useState([]);
  const [bizUnit, setBizUnit] = useState(33); // CP 실측 키(evdm_TPDSpecBomOrderBuyReq TOP1) 사업부문 기본값
  const [selectedSpec, setSelectedSpec] = useState(null);
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [inOutCheckYN, setInOutCheckYN] = useState(true);
  const [bomRows, setBomRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [meta, setMeta] = useState(null);
  const [visibleCols, setVisibleCols] = useState(DEFAULT_GRID_KEYS);
  const [detailRow, setDetailRow] = useState(null);
  const isFirstColsMount = useRef(true);
  const bomReqSeq = useRef(0); // pbom 요청 시퀀스 토큰 — 늦게 도착한 이전 응답이 최신 상태를 덮어쓰는 레이스 방지

  // 표시 컬럼 선택 상태 복원 (localStorage)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(VISIBLE_COLS_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr) || arr.length === 0) return;
      const validKeys = new Set(PBOM_GRID_COLS.map((c) => c.key));
      const filtered = arr.filter((k) => validKeys.has(k));
      if (filtered.length > 0) setVisibleCols(filtered);
    } catch { /* localStorage 접근 불가 시 기본값 유지 */ }
  }, []);

  useEffect(() => {
    if (isFirstColsMount.current) { isFirstColsMount.current = false; return; }
    try {
      localStorage.setItem(VISIBLE_COLS_STORAGE_KEY, JSON.stringify(visibleCols));
    } catch { /* ignore */ }
  }, [visibleCols]);

  // 하위 컨텍스트(주문/관리그룹/PBOM) 전체 리셋 — 사업부/사양/사업부문 변경 시
  const resetToSpecLevel = () => {
    bomReqSeq.current += 1;
    setOrders([]); setSelectedOrder(null);
    setGroups([]); setSelectedGroup(null);
    setBomRows(null); setMeta(null); setError(null); setLoading(false);
  };

  // PBOM만 리셋 — 주문/관리그룹 재선택 시 (둘 중 하나가 아직 없으면 재조회 보류)
  const resetBomOnly = () => {
    bomReqSeq.current += 1;
    setBomRows(null); setMeta(null); setError(null); setLoading(false);
  };

  useEffect(() => {
    fetch('/api/bom-hub-query/spec-structures')
      .then((r) => r.json())
      .then((j) => (j.ok ? setSpecs(j.data.rows) : setError(j.error)))
      .catch(() => setError('사양구조 조회 실패'));
  }, []);

  const loadOrders = useCallback((specSeq, inOut) => {
    fetch(`/api/bom-hub-query/order-info?division=${division}&bizUnit=${bizUnit}&specSeq=${specSeq}&inOutCheckYN=${inOut ? 1 : 0}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setOrders(j.data.rows) : setError(j.error)))
      .catch(() => setError('생산계획 조회 실패'));
  }, [division, bizUnit]);

  const loadGroups = useCallback((specSeq) => {
    fetch(`/api/bom-hub-query/spec-groups?specSeq=${specSeq}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setGroups(j.data.rows) : setError(j.error)))
      .catch(() => setError('관리그룹 조회 실패'));
  }, []);

  const loadBom = useCallback((order, group) => {
    if (!order || !group) return; // 드릴 미완성 — 둘 다 선택돼야 PBOM 조회(주문 무관 뷰 불가, STEP 0 실측)
    const seq = ++bomReqSeq.current;
    setLoading(true); setError(null);
    const q = new URLSearchParams({
      division, companySeq: '1',
      bizUnit: String(order.BizUnit), specSeq: String(order.SpecSeq),
      specSerl: String(group.SpecSerl), orderInfoSeq: String(order.OrderInfoSeq),
    });
    fetch(`/api/bom-hub-query/pbom?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== bomReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) { setBomRows(j.data.rows); setMeta(j.meta); } else { setError(j.error); }
      })
      .catch(() => {
        if (seq !== bomReqSeq.current) return;
        setError('BOM 조회 실패');
      })
      .finally(() => {
        if (seq !== bomReqSeq.current) return;
        setLoading(false);
      });
  }, [division]);

  const onDivision = (d) => {
    const cfg = DIVISION_SP[d];
    if (!cfg || !cfg.sp || cfg.pending) return; // 준비중 분할은 버튼 자체가 disabled — 방어적 재확인
    setDetailRow(null);
    setDivision(d);
    setSelectedSpec(null);
    resetToSpecLevel();
  };
  const onBizUnit = (v) => {
    setDetailRow(null);
    resetToSpecLevel();
    setBizUnit(v); setSelectedSpec(null);
  };
  const onSpec = (specSeq) => {
    setDetailRow(null);
    resetToSpecLevel();
    setSelectedSpec(specSeq);
    loadOrders(specSeq, inOutCheckYN);
    loadGroups(specSeq);
  };
  const onInOut = (v) => {
    setDetailRow(null);
    setInOutCheckYN(v);
    if (selectedSpec) loadOrders(selectedSpec, v);
  };
  const onOrder = (o) => {
    setDetailRow(null);
    setSelectedOrder(o);
    resetBomOnly();
    loadBom(o, selectedGroup);
  };
  const onGroup = (g) => {
    setDetailRow(null);
    setSelectedGroup(g);
    resetBomOnly();
    loadBom(selectedOrder, g);
  };
  const closeDetail = useCallback(() => setDetailRow(null), []);

  return (
    <>
      <Head><title>BOMHub 조회</title></Head>
      <div className={styles.layout}>
        <div>
          <DivisionBar division={division} onDivision={onDivision} />
          <LeftPane specs={specs} bizUnit={bizUnit} onBizUnit={onBizUnit}
            selectedSpec={selectedSpec} onSpec={onSpec}
            orders={orders} selectedOrder={selectedOrder} onOrder={onOrder}
            inOutCheckYN={inOutCheckYN} onInOutCheckYN={onInOut}
            groups={groups} selectedGroup={selectedGroup} onGroup={onGroup} />
        </div>
        <div className={styles.rightPane}>
          {DIVISION_SP[division]?.strategy === 'web-copy' && (
            <div className={styles.webCopyNotice}>
              이미 생성된 PBOM만 표시됩니다 (조회 시 자동 생성하지 않음)
            </div>
          )}
          {meta && bomRows && !loading && !error && (
            <div>총 {meta.rowCount.toLocaleString()}행 · 조회 {Math.round(meta.elapsedMs / 100) / 10}s
              {selectedOrder ? ` · ${selectedOrder.ModelName}/${selectedOrder.SerialNo}` : ''}
              {selectedGroup ? ` · ${selectedGroup.GroupName}` : ''}
              {selectedOrder?.DvDate ? <span className={styles.shippedBadge}>출하 완료된 제품 (조회만 가능)</span> : null}</div>
          )}
          <BomGrid rows={bomRows} loading={loading} error={error} visibleCols={visibleCols} onRowClick={setDetailRow} />
        </div>
        <ColumnPicker visibleCols={visibleCols} onChange={setVisibleCols} />
      </div>
      <RowDetailModal row={detailRow} onClose={closeDetail} />
    </>
  );
}
