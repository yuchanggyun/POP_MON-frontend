// /bom-hub-mgmt — BOMHub관리_EVDM(PgmSeq 2003430) 웹 재현. 마스터(사양구조)→SS1(수주정보/사양구조)
// →SS2(공정품번) 3단 드릴 + 편집·저장. 조회 5종은 T3(lib/bomHubMgmt.mjs 경유 API), 쓰기 4계열은
// T5(POST /api/bom-hub-mgmt/write, 게이트 BOMHUB_MGMT_WRITE_ENABLED 기본 OFF)를 그대로 소비한다.
// 설계 정본: docs/superpowers/specs/2026-08-03-bomhub-mgmt-web-design.md
import { useState } from 'react';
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

  // ── 마스터 조회 ─────────────────────────────────────────────────────────
  const searchSpecs = () => {
    if (!bizUnit) return;
    setSpecsLoading(true); setSpecsError(null);
    fetch(`/api/bom-hub-mgmt/specs?bizUnit=${bizUnit}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setSpecs(j.data.rows); else setSpecsError(j.error); })
      .catch(() => setSpecsError('마스터 조회 실패'))
      .finally(() => setSpecsLoading(false));
  };

  // ── SS1 로드 (병렬: order-info + structures) ───────────────────────────
  const loadOrderInfo = (spec) => {
    setOrderInfoLoading(true); setOrderInfoError(null);
    fetch(`/api/bom-hub-mgmt/order-info?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setOrderInfoRows(j.data.rows); else setOrderInfoError(j.error); })
      .catch(() => setOrderInfoError('수주정보 조회 실패'))
      .finally(() => setOrderInfoLoading(false));
  };
  const loadStructures = (spec) => {
    setStructureLoading(true); setStructureError(null);
    fetch(`/api/bom-hub-mgmt/structures?bizUnit=${spec.BizUnit}&specSeq=${spec.SpecSeq}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setStructureRows(j.data.rows); else setStructureError(j.error); })
      .catch(() => setStructureError('사양구조 조회 실패'))
      .finally(() => setStructureLoading(false));
  };

  const loadItems = (spec, orderRow) => {
    setItemLoading(true); setItemError(null);
    const q = new URLSearchParams({
      bizUnit: String(spec.BizUnit), specSeq: String(spec.SpecSeq), orderInfoSeq: String(orderRow.OrderInfoSeq),
    });
    fetch(`/api/bom-hub-mgmt/items?${q}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) setItemRows(j.data.rows); else setItemError(j.error); })
      .catch(() => setItemError('공정품번 조회 실패'))
      .finally(() => setItemLoading(false));
  };

  // ── 드릴 핸들러 ─────────────────────────────────────────────────────────
  const onSelectSpec = (spec) => {
    setSelectedSpec(spec);
    setOrderInfoRows(null); setOrderInfoError(null);
    setOrderInfoEdits(new Map()); setOrderInfoChecks(new Set()); setOrderInfoAddedRows([]);
    setStructureRows(null); setStructureError(null); setStructureChecks(new Set());
    setSelectedOrderInfo(null);
    setItemRows(null); setItemError(null); setItemEdits(new Map()); setCommentEdits(new Map());
    setEbomTarget(null);
    loadOrderInfo(spec);
    loadStructures(spec);
  };

  const onOrderInfoRowClick = (row) => {
    setSelectedOrderInfo(row);
    setItemEdits(new Map()); setCommentEdits(new Map()); setEbomTarget(null);
    setItemRows(null); setItemError(null);
    loadItems(selectedSpec, row);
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
    const out = [];
    for (const row of itemRows ?? []) {
      const patch = commentEdits.get(row.ItemNo);
      if (patch) out.push({ ...row, ...patch, WorkingTag: 'U' });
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

  const reloadOrderInfo = async () => { if (selectedSpec) loadOrderInfo(selectedSpec); };
  const reloadStructures = async () => { if (selectedSpec) loadStructures(selectedSpec); };
  const reloadItems = async () => { if (selectedSpec && selectedOrderInfo) loadItems(selectedSpec, selectedOrderInfo); };

  const onOrderInfoSave = async () => {
    const rows = buildOrderInfoSaveRows();
    if (rows.length === 0) return;
    const delCount = rows.filter((r) => r.WorkingTag === 'D').length;
    if (!window.confirm(`수주정보 저장 — ${rows.length}건${delCount ? ` (삭제 ${delCount}건 포함)` : ''}\n진행할까요?`)) return;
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
      <div className={styles.layout}>
        {!writeEnabled && (
          <div className={styles.gateBanner}>
            쓰기 게이트가 닫혀 있습니다(BOMHUB_MGMT_WRITE_ENABLED=false) — 조회만 가능합니다.
          </div>
        )}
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
      <EbomModal target={ebomTarget} onClose={() => setEbomTarget(null)} />
    </>
  );
}
