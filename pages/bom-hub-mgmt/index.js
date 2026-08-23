// /bom-hub-mgmt — BOMHub관리_EVDM(PgmSeq 2003430) 웹 재현. 마스터(사양구조)→SS1(수주정보/사양구조)
// →SS2(공정품번) 3단 드릴 + 편집·저장. 조회 5종은 T3(lib/bomHubMgmt.mjs 경유 API), 쓰기 4계열은
// T5(POST /api/bom-hub-mgmt/write, 게이트 BOMHUB_MGMT_WRITE_ENABLED 기본 OFF)를 그대로 소비한다.
// 설계 정본: docs/superpowers/specs/2026-08-03-bomhub-mgmt-web-design.md
import { useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubMgmt.module.css';
import MasterPane from './MasterPane';
import OrderInfoGrid from './OrderInfoGrid';
import StructureGrid from './StructureGrid';
import ItemGrid from './ItemGrid';
import EbomModal from './EbomModal';

let tmpIdSeq = 0;

export default function BomHubMgmtPage() {
  // ── 마스터 ──────────────────────────────────────────────────────────────
  const [bizUnit, setBizUnit] = useState(1);
  const [specs, setSpecs] = useState(null);
  const [specsLoading, setSpecsLoading] = useState(false);
  const [specsError, setSpecsError] = useState(null);
  const [selectedSpec, setSelectedSpec] = useState(null); // {BizUnit, SpecSeq, ...}

  // ── SS1 수주정보 ────────────────────────────────────────────────────────
  const [orderInfoRows, setOrderInfoRows] = useState(null);
  const [orderInfoLoading, setOrderInfoLoading] = useState(false);
  const [orderInfoError, setOrderInfoError] = useState(null);
  const [orderInfoEdits, setOrderInfoEdits] = useState(new Map());   // OrderInfoSeq → patch
  const [orderInfoChecks, setOrderInfoChecks] = useState(new Set()); // 삭제 선택 OrderInfoSeq
  const [orderInfoAddedRows, setOrderInfoAddedRows] = useState([]);  // 로컬 신규행(WorkingTag A)
  const [selectedOrderInfo, setSelectedOrderInfo] = useState(null);  // SS2 조회 트리거 행

  // ── SS1 사양구조 ────────────────────────────────────────────────────────
  const [structureRows, setStructureRows] = useState(null);
  const [structureLoading, setStructureLoading] = useState(false);
  const [structureError, setStructureError] = useState(null);
  const [structureChecks, setStructureChecks] = useState(new Set()); // 삭제 선택 SpecSerl

  // ── SS2 공정품번 ────────────────────────────────────────────────────────
  const [itemRows, setItemRows] = useState(null);
  const [itemLoading, setItemLoading] = useState(false);
  const [itemError, setItemError] = useState(null);
  const [itemEdits, setItemEdits] = useState(new Map());       // SpecSerl → patch
  const [commentEdits, setCommentEdits] = useState(new Map()); // ItemNo → {DesignComment?,RevisionComment?}

  // ── 쓰기 게이트 / 공통 ──────────────────────────────────────────────────
  const [writeEnabled, setWriteEnabled] = useState(true); // 사전 조회 API 없음 — 첫 403 GATE_OFF로 감지
  const [busy, setBusy] = useState(false);
  const [ebomTarget, setEbomTarget] = useState(null);

  // 드릴 요청 시퀀스 토큰(bom-hub-mrp/index.js:40 정본 패턴 이식) — 마스터 A→B 연속 클릭처럼 늦게
  // 도착한 이전 컨텍스트 응답이 최신 상태를 덮어쓰지 못하게 한다. order-info/structures/items 3종이
  // 공유하며, 병렬 호출(order-info+structures)은 같은 토큰을 캡처해 서로를 무효화하지 않는다.
  const reqSeq = useRef(0);

  // 재리뷰 반영 — "지금" 컨텍스트를 가리키는 ref. state는 클로저에 캡처된 클릭 시점 값이라 이후
  // 변화를 못 보므로, 렌더마다 동기 갱신되는 ref로 reload*가 실행 시점의 최신 컨텍스트를 판별한다
  // (아래 reloadOrderInfo/reloadStructures/reloadItems 참조).
  const selectedSpecRef = useRef(selectedSpec);
  selectedSpecRef.current = selectedSpec;
  const selectedOrderInfoRef = useRef(selectedOrderInfo);
  selectedOrderInfoRef.current = selectedOrderInfo;

  // ── 마스터 조회 ─────────────────────────────────────────────────────────
  const searchSpecs = () => {
    if (!bizUnit) return;
    const seq = ++reqSeq.current; // 연속 검색(빠른 재입력) 시 늦게 도착한 이전 검색 결과 폐기(mrp:67-85 동형)
    setSpecsLoading(true); setSpecsError(null);
    fetch(`/api/bom-hub-mgmt/specs?bizUnit=${bizUnit}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) setSpecs(j.data.rows); else setSpecsError(j.error);
      })
      .catch(() => { if (seq === reqSeq.current) setSpecsError('마스터 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setSpecsLoading(false); });
  };

  // ── SS1 로드 (병렬: order-info + structures, 호출측이 공유 토큰 seq를 캡처해 전달) ─────────
  const loadOrderInfo = (spec, seq) => {
    setOrderInfoLoading(true); setOrderInfoError(null);
    fetch(`/api/bom-hub-mgmt/order-info?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setOrderInfoRows(j.data.rows); else setOrderInfoError(j.error);
      })
      .catch(() => { if (seq === reqSeq.current) setOrderInfoError('수주정보 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setOrderInfoLoading(false); });
  };
  const loadStructures = (spec, seq) => {
    setStructureLoading(true); setStructureError(null);
    fetch(`/api/bom-hub-mgmt/structures?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) setStructureRows(j.data.rows); else setStructureError(j.error);
      })
      .catch(() => { if (seq === reqSeq.current) setStructureError('사양구조 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setStructureLoading(false); });
  };

  const loadItems = (spec, orderRow, seq) => {
    setItemLoading(true); setItemError(null);
    const q = new URLSearchParams({
      bizUnit: String(spec.BizUnit), specSeq: String(spec.SpecSeq), orderInfoSeq: String(orderRow.OrderInfoSeq),
    });
    fetch(`/api/bom-hub-mgmt/items?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) setItemRows(j.data.rows); else setItemError(j.error);
      })
      .catch(() => { if (seq === reqSeq.current) setItemError('공정품번 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setItemLoading(false); });
  };

  // ── 드릴 핸들러 ─────────────────────────────────────────────────────────
  const onSelectSpec = (spec) => {
    const seq = ++reqSeq.current; // 새 컨텍스트 — 이전 진행 중이던 order-info/structures/items 요청 전부 무효화
    setSelectedSpec(spec);
    setOrderInfoRows(null); setOrderInfoError(null);
    setOrderInfoEdits(new Map()); setOrderInfoChecks(new Set()); setOrderInfoAddedRows([]);
    setStructureRows(null); setStructureError(null); setStructureChecks(new Set());
    setSelectedOrderInfo(null);
    setItemRows(null); setItemError(null); setItemEdits(new Map()); setCommentEdits(new Map());
    setEbomTarget(null);
    loadOrderInfo(spec, seq);
    loadStructures(spec, seq);
  };

  const onOrderInfoRowClick = (row) => {
    const seq = ++reqSeq.current; // 새 컨텍스트 — 이전 items 요청(및 뒤늦게 남아있던 SS1 요청) 무효화
    setSelectedOrderInfo(row);
    setItemEdits(new Map()); setCommentEdits(new Map()); setEbomTarget(null);
    setItemRows(null); setItemError(null);
    loadItems(selectedSpec, row, seq);
  };

  // ── SS1 수주정보 편집 ───────────────────────────────────────────────────
  const onOrderInfoEdit = (orderInfoSeq, patch) => {
    setOrderInfoEdits((m) => { const n = new Map(m); n.set(orderInfoSeq, { ...n.get(orderInfoSeq), ...patch }); return n; });
  };
  const onOrderInfoToggleCheck = (orderInfoSeq) => {
    setOrderInfoChecks((s) => { const n = new Set(s); if (n.has(orderInfoSeq)) n.delete(orderInfoSeq); else n.add(orderInfoSeq); return n; });
  };
  const onAddOrderInfoRow = () => {
    setOrderInfoAddedRows((rows) => [...rows, { _tmpId: `tmp${(tmpIdSeq += 1)}` }]);
  };
  const onEditAddedOrderInfo = (tmpId, patch) => {
    setOrderInfoAddedRows((rows) => rows.map((r) => (r._tmpId === tmpId ? { ...r, ...patch } : r)));
  };
  const onRemoveAddedOrderInfo = (tmpId) => {
    setOrderInfoAddedRows((rows) => rows.filter((r) => r._tmpId !== tmpId));
  };

  // ── SS1 사양구조 체크 ───────────────────────────────────────────────────
  const onStructureToggleCheck = (specSerl) => {
    setStructureChecks((s) => { const n = new Set(s); if (n.has(specSerl)) n.delete(specSerl); else n.add(specSerl); return n; });
  };

  // ── SS2 편집 ────────────────────────────────────────────────────────────
  const onItemEdit = (specSerl, patch) => {
    setItemEdits((m) => { const n = new Map(m); n.set(specSerl, { ...n.get(specSerl), ...patch }); return n; });
  };
  const onCommentEdit = (itemNo, patch) => {
    setCommentEdits((m) => { const n = new Map(m); n.set(itemNo, { ...n.get(itemNo), ...patch }); return n; });
  };

  // ── EBOM 요약 ───────────────────────────────────────────────────────────
  const onEbom = (row) => {
    setEbomTarget({
      bizUnit: String(selectedSpec?.BizUnit ?? ''),
      itemNo: row.ItemNo ?? '',
      itemSeq: row.ItemSeq ?? 0,
      itemBomRev: row.ItemBomRev ?? '',
      qty: row.Qty ?? 0,
      assetSeq: row.AssetSeq ?? 0,
      isGroupItem: row.IsGroupItem ?? '0',
      serialNo: selectedOrderInfo?.SerialNo ?? '',
      specSeq: selectedSpec?.SpecSeq ?? 0,
      specSerl: row.SpecSerl ?? 0,
      modelSeq: selectedOrderInfo?.ModelSeq ?? 0,
      orderInfoSeq: selectedOrderInfo?.OrderInfoSeq ?? 0,
    });
  };

  // ── 쓰기 공통 실행기 — buyreq/mrp 관행: 실패 코드별 안내, 성공 시 refetch ──
  async function doWrite(action, rows, refetch) {
    setBusy(true);
    try {
      const res = await fetch('/api/bom-hub-mgmt/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, rows }),
      });
      const body = await res.json();
      if (!body.ok) {
        if (body.code === 'CONFLICT') {
          alert('다른 사용자가 먼저 수정했습니다. 재조회 후 다시 시도하세요.');
          await refetch();
        } else if (body.code === 'GATE_OFF') {
          setWriteEnabled(false);
          alert('쓰기 게이트가 닫혀 있습니다(검증 전).');
        } else if (body.code === 'BUSY') {
          alert('다른 저장이 진행 중입니다. 잠시 후 다시 시도하세요.');
        } else if (body.code === 'SP_REJECTED') {
          const msg = Array.isArray(body.rows) ? body.rows.map((r) => r.Result).filter(Boolean).join('\n') : '';
          alert(`저장 거부:\n${msg || body.error || body.code}`);
        } else {
          alert(`저장 거부: ${body.error ?? body.code}`);
        }
        return false;
      }
      await refetch();
      return true;
    } catch {
      alert('쓰기 요청 실패 (네트워크/서버)');
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ── 저장 행 조립 (buyreq :271 관행 — 전체행 병합으로 미편집 컬럼 공백화 차단) ──
  function buildOrderInfoSaveRows() {
    const out = [];
    for (const row of orderInfoRows ?? []) {
      const patch = orderInfoEdits.get(row.OrderInfoSeq);
      if (orderInfoChecks.has(row.OrderInfoSeq)) out.push({ ...row, ...patch, WorkingTag: 'D' });
      else if (patch) out.push({ ...row, ...patch, WorkingTag: 'U' }); // row에 _lock 이미 포함(조회 병합)
    }
    for (const added of orderInfoAddedRows) {
      const { _tmpId, ...rest } = added;
      out.push({ ...rest, BizUnit: selectedSpec.BizUnit, SpecSeq: selectedSpec.SpecSeq, WorkingTag: 'A' });
    }
    return out;
  }
  function buildItemSaveRows() {
    const out = [];
    for (const row of itemRows ?? []) {
      const patch = itemEdits.get(row.SpecSerl);
      if (patch) out.push({ ...row, ...patch, WorkingTag: 'U' });
    }
    return out;
  }
  function buildCommentSaveRows() {
    // M-1(최종 whole-branch 리뷰, 2026-08-03) — 코멘트는 ItemNo+BizUnit 키(EVDM_TPDBomPartInfo)로
    // upsert되는데 itemRows는 SpecSerl 단위라 같은 ItemNo가 여러 행(공정 분기 등)으로 중복될 수 있다.
    // dedupe 없이 그대로 보내면 동일 upsert가 같은 요청 안에서 중복 전송돼 첫 코멘트 등록 시
    // PK 충돌 500이 난다 — ItemNo 최초 1행만 채택한다.
    const out = [];
    const seenItemNo = new Set();
    for (const row of itemRows ?? []) {
      const patch = commentEdits.get(row.ItemNo);
      if (!patch) continue;
      if (seenItemNo.has(row.ItemNo)) continue;
      seenItemNo.add(row.ItemNo);
      out.push({ ...row, ...patch, WorkingTag: 'U' });
    }
    return out;
  }
  function buildStructureDeleteRows() {
    const out = [];
    for (const row of structureRows ?? []) {
      if (structureChecks.has(row.SpecSerl)) {
        out.push({ ...row, BizUnit: selectedSpec.BizUnit, SpecSeq: selectedSpec.SpecSeq, WorkingTag: 'D' });
      }
    }
    return out;
  }

  // 저장 후 재조회 — 재리뷰 지적 반영: doWrite의 POST가 대기하는 동안 사용자가 다른 사양/행으로
  // 이동했을 수 있다. reload*는 클릭 시점 클로저(selectedSpec/selectedOrderInfo)로 "무엇을" 다시
  // 불러올지 알지만, 그걸 그대로 재조회해 새 토큰을 발급하면 그 응답이 "가장 최신 토큰"이 되어
  // 화면에 이미 표시 중인 새 컨텍스트를 덮어쓴다(reqSeq 가드만으로는 stale write가 항상 이긴다).
  // 그래서 실행 시점에 selected*Ref(렌더마다 동기 갱신되는 "지금" 값)와 클로저 값을 대조해, 그 사이
  // 사용자가 다른 컨텍스트로 옮겨갔으면 재조회 자체를 건너뛴다.
  const reloadOrderInfo = async () => {
    if (!selectedSpec) return;
    const cur = selectedSpecRef.current;
    if (!cur || cur.BizUnit !== selectedSpec.BizUnit || cur.SpecSeq !== selectedSpec.SpecSeq) return; // 그 사이 다른 사양으로 이동 — 스킵
    loadOrderInfo(selectedSpec, ++reqSeq.current);
  };
  const reloadStructures = async () => {
    if (!selectedSpec) return;
    const cur = selectedSpecRef.current;
    if (!cur || cur.BizUnit !== selectedSpec.BizUnit || cur.SpecSeq !== selectedSpec.SpecSeq) return;
    loadStructures(selectedSpec, ++reqSeq.current);
  };
  const reloadItems = async () => {
    if (!selectedSpec || !selectedOrderInfo) return;
    const cur = selectedOrderInfoRef.current;
    if (!cur || cur.OrderInfoSeq !== selectedOrderInfo.OrderInfoSeq) return; // 그 사이 다른 수주정보 행으로 이동 — 스킵
    loadItems(selectedSpec, selectedOrderInfo, ++reqSeq.current);
  };

  const onOrderInfoSave = async () => {
    const rows = buildOrderInfoSaveRows();
    if (rows.length === 0) return;
    const delCount = rows.filter((r) => r.WorkingTag === 'D').length;
    if (!window.confirm(`수주정보 저장 — ${rows.length}건${delCount ? ` (삭제 ${delCount}건 포함)` : ''}\n진행할까요?`)) return;
    // 삭제 포함 시 사양구조삭제와 동일한 2단 확인(비가역 작업 관행) — 1단은 위 변경 요약, 2단은 삭제 전용 재확인.
    if (delCount > 0 && !window.confirm(`삭제 ${delCount}건 포함 — 정말 저장하시겠습니까?`)) return;
    const ok = await doWrite('orderInfoSave', rows, reloadOrderInfo);
    if (ok) {
      setOrderInfoEdits(new Map()); setOrderInfoChecks(new Set()); setOrderInfoAddedRows([]);
      if (selectedOrderInfo && orderInfoChecks.has(selectedOrderInfo.OrderInfoSeq)) {
        setSelectedOrderInfo(null); setItemRows(null);
      }
    }
  };
  const onItemSave = async () => {
    const rows = buildItemSaveRows();
    if (rows.length === 0) return;
    if (!window.confirm(`공정품번 저장 — ${rows.length}건 저장할까요?`)) return;
    const ok = await doWrite('itemSave', rows, reloadItems);
    if (ok) setItemEdits(new Map());
  };
  const onCommentSave = async () => {
    const rows = buildCommentSaveRows();
    if (rows.length === 0) return;
    if (!window.confirm(`설계/변경 코멘트 저장 — ${rows.length}건 저장할까요?`)) return;
    const ok = await doWrite('commentSave', rows, reloadItems);
    if (ok) setCommentEdits(new Map());
  };
  const onStructureDelete = async () => {
    const rows = buildStructureDeleteRows();
    if (rows.length === 0) return;
    if (!window.confirm(`사양구조 삭제 — ${rows.length}건\n삭제된 항목은 복구할 수 없습니다.`)) return;
    if (!window.confirm('정말 삭제합니까?')) return;
    const ok = await doWrite('structureDelete', rows, reloadStructures);
    if (ok) setStructureChecks(new Set());
  };

  const orderInfoDirtyCount = orderInfoEdits.size + orderInfoChecks.size + orderInfoAddedRows.length;
  const itemDirtyCount = itemEdits.size;
  const commentDirtyCount = commentEdits.size;

  return (
    <>
      <Head><title>BOMHub 관리</title></Head>
      <div className={styles.shell}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderLeft}>
            <h1 className={styles.pageTitle}>BOMHub 관리<span className={styles.pageSubtitle}>일반</span></h1>
            <div className={styles.pageBreadcrumb}>
              {selectedSpec
                ? <>사업부문 <b>{selectedSpec.BizUnit}</b> · 사양 <b>{selectedSpec.SpecSeq}</b>
                    {selectedOrderInfo ? <> · 호기 <b>{selectedOrderInfo.SerialNo}</b></> : null}</>
                : '마스터에서 사양을 선택하세요'}
            </div>
          </div>
          <div className={styles.pageHeaderRight}>
            <span className={writeEnabled ? styles.gateOn : styles.gateOff} style={{ marginLeft: 0 }}>
              {writeEnabled ? '쓰기 가능' : '조회 전용'}
            </span>
          </div>
        </div>

        {!writeEnabled && (
          <div className={styles.gateBanner}>
            쓰기 게이트가 닫혀 있습니다(BOMHUB_MGMT_WRITE_ENABLED=false) — 조회만 가능합니다.
          </div>
        )}

        <div className={styles.layout}>
          <MasterPane bizUnit={bizUnit} onBizUnit={setBizUnit} onSearch={searchSpecs}
            specs={specs} loading={specsLoading} error={specsError}
            selectedSpec={selectedSpec} onSelect={onSelectSpec} />

          <div className={styles.middlePane}>
            <OrderInfoGrid
              rows={orderInfoRows} addedRows={orderInfoAddedRows}
              edits={orderInfoEdits} checks={orderInfoChecks}
              onEdit={onOrderInfoEdit} onEditAdded={onEditAddedOrderInfo}
              onToggleCheck={onOrderInfoToggleCheck} onRemoveAdded={onRemoveAddedOrderInfo}
              onAddRow={onAddOrderInfoRow}
              activeKey={selectedOrderInfo?.OrderInfoSeq} onRowClick={onOrderInfoRowClick}
              editable={writeEnabled} busy={busy} dirtyCount={orderInfoDirtyCount} onSave={onOrderInfoSave}
              loading={orderInfoLoading} error={orderInfoError} />
            <StructureGrid
              rows={structureRows} checks={structureChecks} onToggleCheck={onStructureToggleCheck}
              editable={writeEnabled} busy={busy} onDelete={onStructureDelete}
              loading={structureLoading} error={structureError} />
          </div>

          <div className={styles.rightPane}>
            <ItemGrid
              rows={itemRows} edits={itemEdits} onEdit={onItemEdit}
              commentEdits={commentEdits} onCommentEdit={onCommentEdit}
              editable={writeEnabled} busy={busy}
              dirtyCount={itemDirtyCount} onSave={onItemSave}
              commentDirtyCount={commentDirtyCount} onCommentSave={onCommentSave}
              onEbom={onEbom} loading={itemLoading} error={itemError} />
          </div>
        </div>
      </div>
      <EbomModal target={ebomTarget} onClose={() => setEbomTarget(null)} />
    </>
  );
}
