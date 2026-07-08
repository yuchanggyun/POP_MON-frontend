// /bom-hub-mrp — BOMHub MRP_EVDM (PgmSeq 2003695) 웹 재현.
// 조회 라이브 + 쓰기 5액션(env 게이트 MRP_WRITE_ENABLED). 원본과의 편차 3건은 계획 Global Constraints 참조.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './BomHubMrp.module.css';
import FilterBar from './FilterBar';
import Toolbar from './Toolbar';
import UserPicker from './UserPicker';
import MasterGrid from './MasterGrid';
import ItemGrid from './ItemGrid';
import DetailGrids from './DetailGrids';
import StockModal from './StockModal';
import { DEFAULTS } from '../../lib/mrpCodes.mjs';

const USER_KEY = 'bomhubmrp.user.v1';
const ymd = (dateStr) => (dateStr ? dateStr.replaceAll('-', '') : '');

export default function BomHubMrpPage() {
  const [combos, setCombos] = useState({ bizUnits: [], specs: [], serchFlags: [] });
  const [writeEnabled, setWriteEnabled] = useState(false);
  const [filters, setFilters] = useState({
    bizUnit: DEFAULTS.bizUnit, specSeq: DEFAULTS.specSeq, orderSeq: '', monthly: '',
    createUser: 0, createUserName: '', fromDate: '', toDate: '', serchFlag: DEFAULTS.serchFlag,
  });
  const [masterRows, setMasterRows] = useState(null);
  const [activeMaster, setActiveMaster] = useState(null); // 선택된 SS1 행 객체
  const [itemRows, setItemRows] = useState(null);
  const [activeItem, setActiveItem] = useState(null);     // 선택된 SS3 행 객체
  const [poDates, setPoDates] = useState([]);
  const [details, setDetails] = useState([]);
  const [masterEdits, setMasterEdits] = useState(new Map()); // OrderSeq → {IsCfm?, Remark?}
  const [itemEdits, setItemEdits] = useState(new Map());     // OrderSerl → {FixQty?, IsCfm?}
  const [itemChecks, setItemChecks] = useState(new Set());   // 삭제 선택 OrderSerl
  const [user, setUser] = useState(null);
  const [picker, setPicker] = useState(null); // 'user' | 'creator' | null
  const [stock, setStock] = useState(null);   // {kind:'rev'|'wh', itemNo}
  const [loading, setLoading] = useState({ master: false, items: false });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const reqSeq = useRef(0);

  // 담당자 복원 + 콤보 로드
  useEffect(() => {
    try { const raw = localStorage.getItem(USER_KEY); if (raw) setUser(JSON.parse(raw)); } catch { /* ignore */ }
    loadCodes(DEFAULTS.bizUnit);
  }, []);

  const loadCodes = (bizUnit) => {
    fetch(`/api/bom-hub-mrp/codes?bizUnit=${bizUnit}`)
      .then((r) => r.json())
      .then((j) => { if (j.ok) { setCombos(j.data); setWriteEnabled(j.data.writeEnabled); } else setError(j.error); })
      .catch(() => setError('코드 조회 실패'));
  };

  const resetDownstream = () => {
    reqSeq.current += 1;
    setActiveMaster(null); setItemRows(null); setActiveItem(null);
    setPoDates([]); setDetails([]);
    setMasterEdits(new Map()); setItemEdits(new Map()); setItemChecks(new Set());
  };

  const onFilters = (f) => {
    if (f.bizUnit !== filters.bizUnit) loadCodes(f.bizUnit); // 사양구조 종속 재조회 (원본 M16)
    setFilters(f);
  };

  const searchMasters = useCallback(() => {
    resetDownstream();
    const seq = reqSeq.current;               // resetDownstream already bumped the token; capture it
    setLoading((l) => ({ ...l, master: true })); setError(null);
    const q = new URLSearchParams({
      bizUnit: String(filters.bizUnit), specSeq: String(filters.specSeq),
      orderSeq: String(filters.orderSeq || 0), monthly: filters.monthly,
      createUser: String(filters.createUser || 0),
      fromDate: ymd(filters.fromDate), toDate: ymd(filters.toDate),
      serchFlag: String(filters.serchFlag),
    });
    fetch(`/api/bom-hub-mrp/mrp-list?${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;   // 뒤늦은 이전 응답 폐기
        if (j.ok) setMasterRows(j.data.rows); else setError(j.error);
      })
      .catch(() => { if (seq !== reqSeq.current) return; setError('MRP 조회 실패'); })
      .finally(() => { if (seq !== reqSeq.current) return; setLoading((l) => ({ ...l, master: false })); });
  }, [filters]);

  // SS1 행 클릭 → SS3 조회 (편차 1: 원본 더블클릭+자동계산 대신 조회만)
  const onMasterRow = useCallback((row) => {
    const seq = ++reqSeq.current;
    setError(null);
    setActiveMaster(row); setActiveItem(null); setPoDates([]); setDetails([]);
    setItemEdits(new Map()); setItemChecks(new Set());
    setItemRows(null); setLoading((l) => ({ ...l, items: true }));
    fetch(`/api/bom-hub-mrp/items?orderSeq=${row.OrderSeq}`)
      .then((r) => r.json())
      .then((j) => { if (seq !== reqSeq.current) return; if (j.ok) setItemRows(j.data.rows); else setError(j.error); })
      .catch(() => { if (seq === reqSeq.current) setError('자재집계 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setLoading((l) => ({ ...l, items: false })); });
  }, []);

  // SS3 행 클릭 → SS4/SS5 (편차 3: 원본 더블클릭 → 웹 클릭)
  const onItemRow = useCallback((row) => {
    const seq = ++reqSeq.current;
    setActiveItem(row);
    fetch(`/api/bom-hub-mrp/details?orderSeq=${row.OrderSeq}&orderSerl=${row.OrderSerl}`)
      .then((r) => r.json())
      .then((j) => { if (seq !== reqSeq.current) return; if (j.ok) { setPoDates(j.data.poDates); setDetails(j.data.details); } })
      .catch(() => { /* 상세 실패는 치명 아님 */ });
  }, []);

  const onMasterEdit = (orderSeq, patch) => {
    setMasterEdits((m) => { const n = new Map(m); n.set(orderSeq, { ...n.get(orderSeq), ...patch }); return n; });
  };
  const onItemEdit = (orderSerl, patch) => {
    setItemEdits((m) => { const n = new Map(m); n.set(orderSerl, { ...n.get(orderSerl), ...patch }); return n; });
  };
  const onPickUser = (u) => {
    setUser(u);
    try { localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch { /* ignore */ }
  };
  const onPickCreator = (u) => setFilters((f) => ({ ...f, createUser: u ? u.UserSeq : 0, createUserName: u ? u.UserName : '' }));

  // 쓰기 공통 실행기 — 성공 시 원본 Lua 재조회 규칙(R6), 실패 시 SP Result 그대로 표시(R7)
  const doWrite = async (action, rows, after) => {
    if (!user) { alert('담당자를 먼저 선택하세요.'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/bom-hub-mrp/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, userSeq: user.UserSeq, rows }),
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

  const refreshItems = () => activeMaster && onMasterRow(activeMaster);

  const writeActions = {
    // MRP확정저장 — SS1 IsCfm/Remark 변경 행. Remark는 현재값 동봉 필수 (MrpCon이 XML값으로 덮어씀)
    onConfirm: () => {
      const rows = [...masterEdits.entries()].map(([orderSeq, e]) => {
        const orig = masterRows.find((r) => r.OrderSeq === orderSeq);
        if (!orig) return null;
        return { OrderSeq: orderSeq, IsCfm: e.IsCfm ?? orig.IsCfm, Remark: e.Remark ?? orig.Remark ?? '' };
      }).filter(Boolean);
      if (rows.length === 0) return;
      const on = rows.filter((r) => r.IsCfm === '1').length;
      if (!window.confirm(`MRP확정저장 — ${rows.length}건 (확정 ${on} / 해제 ${rows.length - on})\n확정 시 자재집계 편집이 잠깁니다. 진행할까요?`)) return;
      doWrite('mrpConfirm', rows, searchMasters);
    },
    // MRP생성내역삭제 — 선택(활성) MRP 1건. 비가역 (5테이블 DELETE + PBOM MRPYN 해제)
    onMrpDelete: () => {
      if (!activeMaster) return;
      const m = activeMaster;
      if (!window.confirm(`MRP생성내역삭제 — MRP번호 ${m.OrderSeq} (${m.Monthly} ${m.Rev}차)\n헤더·자재집계·상세가 전부 삭제됩니다 (복구 불가).`)) return;
      if (!window.confirm(`정말 삭제합니까? MRP번호 ${m.OrderSeq}`)) return;
      doWrite('mrpDelete', [{ OrderSeq: m.OrderSeq, BizUnit: m.BizUnit }], searchMasters);
    },
    // 자재집계내역저장 — SS3 FixQty/IsCfm 변경 행
    onItemSave: () => {
      const rows = [...itemEdits.entries()].map(([orderSerl, e]) => {
        const orig = itemRows.find((r) => r.OrderSerl === orderSerl);
        if (!orig) return null;
        return {
          OrderSeq: orig.OrderSeq, OrderSerl: orderSerl,
          FixQty: e.FixQty ?? orig.FixQty ?? 0, IsCfm: e.IsCfm ?? orig.IsCfm,
        };
      }).filter(Boolean);
      if (rows.length === 0) return;
      if (!window.confirm(`자재집계내역저장 — ${rows.length}건 저장할까요?`)) return;
      doWrite('itemSave', rows, refreshItems);
    },
    // 자재집계삭제 — 체크 행만 (D 아닌 행 혼입 금지 — 서버도 재차 강제)
    onItemDelete: () => {
      if (!activeMaster) return;
      if (itemChecks.size === 0) return;
      const rows = [...itemChecks].map((serl) => {
        const orig = itemRows.find((r) => r.OrderSerl === serl);
        if (!orig) return null;
        return { OrderSeq: orig.OrderSeq, OrderSerl: serl, BizUnit: activeMaster.BizUnit };
      }).filter(Boolean);
      if (!window.confirm(`자재집계삭제 — ${rows.length}건 (자재: ${rows.slice(0, 5).map((r) => itemRows.find((x) => x.OrderSerl === r.OrderSerl)?.ItemNo).join(', ')}${rows.length > 5 ? ' 외' : ''})\n라인·상세가 삭제되고 PBOM 연결이 해제됩니다.`)) return;
      if (!window.confirm('정말 삭제합니까?')) return;
      doWrite('itemDelete', rows, refreshItems);
    },
    // 발주 권고량 계산 — 미확정 행 수량 재계산. 수기 FixQty가 공식값으로 덮어써짐(agent2 §4) — 경고 필수
    onCalc: () => {
      if (!activeMaster) return;
      if (!window.confirm(`발주 권고량 계산 — MRP번호 ${activeMaster.OrderSeq}\n미확정 자재의 수량(입고/출고예정·가용재고·발주권고량)이 재계산되고,\n수기 조정한 구매확정수량도 계산값으로 덮어써집니다. 진행할까요?`)) return;
      doWrite('stkQtySum', [{ OrderSeq: activeMaster.OrderSeq, BizUnit: activeMaster.BizUnit }], refreshItems);
    },
    onRevStock: () => activeItem && setStock({ kind: 'rev', itemNo: activeItem.ItemNo }),
  };

  const masterConfirmed = activeMaster ? (masterEdits.get(activeMaster.OrderSeq)?.IsCfm ?? activeMaster.IsCfm) === '1' : false;

  return (
    <>
      <Head><title>BOMHub MRP</title></Head>
      <div className={styles.layout}>
        <Toolbar user={user} onPickUser={() => setPicker('user')} writeEnabled={writeEnabled}
          canWrite={{ masterSelected: !!activeMaster, itemSelected: !!activeItem, itemChecked: itemChecks.size }}
          dirty={{ master: masterEdits.size, items: itemEdits.size }}
          actions={writeActions} busy={busy} />
        <FilterBar filters={filters} onChange={onFilters} combos={combos}
          onSearch={searchMasters} onPickCreator={() => setPicker('creator')} loading={loading.master} />
        <div className={styles.panes}>
          <div className={styles.pane}>
            <div className={styles.paneTitle}>MRP생성내역{masterRows ? ` (${masterRows.length})` : ''}</div>
            <div className={styles.paneBody}>
              <MasterGrid rows={masterRows} activeKey={activeMaster?.OrderSeq} onRowClick={onMasterRow}
                edits={masterEdits} onEdit={onMasterEdit} writeEnabled={writeEnabled}
                loading={loading.master} error={error} />
            </div>
          </div>
          <div className={styles.rightPanes}>
            <div className={styles.pane}>
              <div className={styles.paneTitle}>
                자재집계내역{itemRows ? ` (${itemRows.length})` : ''}
                <button className={styles.toolBtn} disabled={!writeEnabled || !activeMaster || masterConfirmed || busy}
                  onClick={writeActions.onCalc}>발주 권고량 계산</button>
              </div>
              <div className={styles.paneBody}>
                <ItemGrid rows={itemRows} activeKey={activeItem?.OrderSerl} onRowClick={onItemRow}
                  edits={itemEdits} onEdit={onItemEdit} checks={itemChecks} onChecks={setItemChecks}
                  editable={writeEnabled && !masterConfirmed} loading={loading.items}
                  onWhStock={(itemNo) => setStock({ kind: 'wh', itemNo })} />
              </div>
            </div>
            <DetailGrids poDates={poDates} details={details} />
          </div>
        </div>
      </div>
      <UserPicker open={picker !== null} title={picker === 'creator' ? '생성자 선택' : '담당자 선택'}
        onClose={() => setPicker(null)}
        onPick={picker === 'creator' ? onPickCreator : onPickUser} />
      <StockModal stock={stock} bizUnit={activeMaster?.BizUnit ?? filters.bizUnit} onClose={() => setStock(null)} />
    </>
  );
}
