// /wms/entry — 통합 기록 입력(적치/이동/차감). 품목 검색→위치 제안→저장(멱등)→즉시취소, PICK 재고부족 예외경로.
import { useCallback, useEffect, useRef, useState } from 'react';

type ItemRow = { ItemSeq: number; ItemNo: string; ItemName: string; Spec: string };
type LocationRow = { LocationSeq: number; LocationCode: string; Zone: string; Rack: string; Cell: string; LevelNo: string; LocationType: number; Status: number; SortOrder: number };
type SuggestRow =
  | { source: 'WMS'; locationSeq: number; locationCode: string; qty: number; lotNo: string }
  | { source: 'SEED'; legacyLocation: string };

type TabType = 'PUTAWAY' | 'MOVE' | 'PICK';
const TAB_LABEL: Record<TabType, string> = { PUTAWAY: '적치', MOVE: '이동', PICK: '차감' };
const TAB_RULES: Record<TabType, { from: boolean; to: boolean }> = {
  PUTAWAY: { from: false, to: true },
  MOVE: { from: true, to: true },
  PICK: { from: true, to: false },
};
const CANCEL_MS = 30000;

export default function WmsEntry() {
  const [tab, setTab] = useState<TabType>('PUTAWAY');
  const [locations, setLocations] = useState<LocationRow[]>([]);

  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<ItemRow[]>([]);
  const [selectedItem, setSelectedItem] = useState<ItemRow | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestRow[]>([]);

  const [fromCode, setFromCode] = useState('');
  const [toCode, setToCode] = useState('');
  const [fromOpen, setFromOpen] = useState(false);
  const [toOpen, setToOpen] = useState(false);
  const [qty, setQty] = useState('');

  const [msg, setMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<{ transSeq: number; label: string; expiresAt: number; duplicated: boolean } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [exceptionDialog, setExceptionDialog] = useState<{ fromLocationSeq: number; alternatives: SuggestRow[] } | null>(null);

  const entryReqIdRef = useRef<string | null>(null);

  const rule = TAB_RULES[tab];

  // 확정 로케이션 목록(자동완성용) — 782 부품배관창고, Status=1만
  const loadLocations = useCallback(async () => {
    const r = await fetch('/api/wms/locations?whSeq=782&status=1');
    const j = await r.json();
    if (j.ok) setLocations(j.data.rows);
  }, []);
  useEffect(() => { loadLocations(); }, [loadLocations]);

  // 품목 검색 — 300ms 디바운스
  useEffect(() => {
    const q = itemQuery.trim();
    if (q.length < 2) { setItemResults([]); return; }
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/wms/item-lookup?q=${encodeURIComponent(q)}`);
        const j = await r.json();
        setItemResults(j.ok ? j.data.rows : []);
      } catch { setItemResults([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [itemQuery]);

  // 품목 선택 시 위치 제안 로드
  useEffect(() => {
    if (!selectedItem) { setSuggestions([]); return; }
    (async () => {
      try {
        const r = await fetch(`/api/wms/item-lookup?itemSeq=${selectedItem.ItemSeq}`);
        const j = await r.json();
        setSuggestions(j.ok ? j.data.rows : []);
      } catch { setSuggestions([]); }
    })();
  }, [selectedItem]);

  // 취소 가능 남은시간 카운트다운
  useEffect(() => {
    if (!lastSaved) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [lastSaved]);
  const remainingSec = lastSaved ? Math.max(0, Math.ceil((lastSaved.expiresAt - now) / 1000)) : 0;

  function resolveSeq(code: string): number | null {
    const c = code.trim().toUpperCase();
    if (!c) return null;
    const found = locations.find((l) => l.LocationCode.toUpperCase() === c);
    return found ? found.LocationSeq : null;
  }
  function matchLocations(code: string): LocationRow[] {
    const c = code.trim().toUpperCase();
    if (!c) return [];
    return locations.filter((l) => l.LocationCode.toUpperCase().startsWith(c)).slice(0, 8);
  }

  function selectItem(row: ItemRow) {
    setSelectedItem(row);
    setItemQuery('');
    setItemResults([]);
  }
  function clearItem() {
    setSelectedItem(null);
    setSuggestions([]);
  }

  function pickSuggestion(row: SuggestRow) {
    const code = row.source === 'WMS' ? row.locationCode : row.legacyLocation.toUpperCase();
    // PUTAWAY는 도착만 있음(기존 재고 위치에 적재하는 용도), MOVE/PICK은 출발(현재 위치)을 채움
    if (tab === 'PUTAWAY') setToCode(code);
    else setFromCode(code);
  }

  function switchTab(t: TabType) {
    setTab(t);
    setFromCode('');
    setToCode('');
    setMsg('');
  }

  async function handleSave() {
    setMsg('');
    if (!selectedItem) { setMsg('품목을 선택하세요'); return; }
    const qtyNum = Number(qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) { setMsg('수량을 확인하세요'); return; }
    let fromLocationSeq: number | undefined;
    let toLocationSeq: number | undefined;
    if (rule.from) {
      const seq = resolveSeq(fromCode);
      if (!seq) { setMsg('출발 위치 코드를 확인하세요(확정 로케이션만 가능)'); return; }
      fromLocationSeq = seq;
    }
    if (rule.to) {
      const seq = resolveSeq(toCode);
      if (!seq) { setMsg('도착 위치 코드를 확인하세요(확정 로케이션만 가능)'); return; }
      toLocationSeq = seq;
    }
    if (tab === 'MOVE' && fromLocationSeq === toLocationSeq) { setMsg('이동은 출발≠도착이어야 합니다'); return; }

    if (!entryReqIdRef.current) entryReqIdRef.current = crypto.randomUUID();
    setSaving(true);
    try {
      const r = await fetch('/api/wms/trans-save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'entry', transType: tab, clientReqId: entryReqIdRef.current, itemSeq: selectedItem.ItemSeq, qty: qtyNum, fromLocationSeq, toLocationSeq }),
      });
      const j = await r.json();
      if (j.ok) {
        entryReqIdRef.current = null; // 성공 → 다음 요청은 신규 ID
        const dup = !!j.data.duplicated;
        setLastSaved({ transSeq: j.data.transSeq, label: `${TAB_LABEL[tab]} ${selectedItem.ItemNo} ${qtyNum}`, expiresAt: Date.now() + CANCEL_MS, duplicated: dup });
        setMsg(dup ? '이미 처리된 요청입니다(중복 방지)' : '저장되었습니다');
        // 연속 입력 최적화: 품목·수량만 초기화, 로케이션 유지
        setSelectedItem(null); setSuggestions([]); setItemQuery(''); setQty('');
      } else if (j.code === 'INSUFFICIENT' && fromLocationSeq) {
        setExceptionDialog({ fromLocationSeq, alternatives: j.alternatives || [] });
        setMsg('재고 부족 — 대안 위치를 확인하거나 불일치를 신고하세요');
      } else {
        setMsg(`${j.code || 'ERR'}: ${j.error || '저장 실패'}`);
      }
    } catch {
      setMsg('네트워크 오류 — 다시 시도하세요(재시도 시 동일 요청으로 처리됩니다)');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelLast() {
    if (!lastSaved) return;
    const reason = window.prompt('취소 사유를 입력하세요');
    if (reason === null) return;
    if (!reason.trim()) { setMsg('취소 사유가 필요합니다'); return; }
    try {
      const r = await fetch('/api/wms/trans-save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'cancel', transSeq: lastSaved.transSeq, reason, clientReqId: crypto.randomUUID() }),
      });
      const j = await r.json();
      if (j.ok) { setMsg('방금 기록이 취소되었습니다'); setLastSaved(null); }
      else setMsg(`${j.code || 'ERR'}: ${j.error || '취소 실패'}`);
    } catch { setMsg('네트워크 오류 — 취소 실패'); }
  }

  async function handleExceptionReport() {
    if (!exceptionDialog || !selectedItem) return;
    const reason = window.prompt('불일치 신고 사유를 입력하세요(필수)');
    if (!reason || !reason.trim()) { setMsg('사유 입력이 필요합니다'); return; }
    const qtyNum = Number(qty) || 0;
    try {
      const r = await fetch('/api/wms/trans-save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'entry', transType: 'EXCEPTION', clientReqId: crypto.randomUUID(), itemSeq: selectedItem.ItemSeq, qty: qtyNum, fromLocationSeq: exceptionDialog.fromLocationSeq, reason }),
      });
      const j = await r.json();
      if (j.ok) {
        setMsg('불일치 신고 접수(재고는 변동되지 않음) — 업무를 계속 진행하세요');
        setExceptionDialog(null);
        setSelectedItem(null); setSuggestions([]); setItemQuery(''); setQty('');
      } else {
        setMsg(`${j.code || 'ERR'}: ${j.error || '신고 실패'}`);
      }
    } catch { setMsg('네트워크 오류 — 신고 실패'); }
  }

  return (
    <div style={{ padding: 16, maxWidth: 640 }}>
      <h1>통합 기록 입력 (782 부품배관창고)</h1>

      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {(Object.keys(TAB_LABEL) as TabType[]).map((t) => (
          <button key={t} onClick={() => switchTab(t)}
            style={{ padding: '6px 16px', fontWeight: tab === t ? 700 : 400, background: tab === t ? '#333' : '#eee', color: tab === t ? '#fff' : '#000', border: '1px solid #999' }}>
            {TAB_LABEL[t]}
          </button>
        ))}
      </div>

      {/* 품목 검색 */}
      <div style={{ marginBottom: 12, position: 'relative' }}>
        <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>품목</label>
        {selectedItem ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #999', padding: '6px 8px' }}>
            <span style={{ fontFamily: 'monospace' }}>{selectedItem.ItemNo}</span>
            <span>{selectedItem.ItemName}</span>
            <span style={{ color: '#888', fontSize: 12 }}>{selectedItem.Spec}</span>
            <button onClick={clearItem} style={{ marginLeft: 'auto' }}>변경</button>
          </div>
        ) : (
          <>
            <input value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} placeholder="품번/품명 2자 이상 입력" style={{ width: '100%', padding: 6 }} />
            {itemResults.length > 0 && (
              <div style={{ border: '1px solid #ccc', maxHeight: 220, overflowY: 'auto', position: 'absolute', background: '#fff', zIndex: 10, width: '100%' }}>
                {itemResults.map((it) => (
                  <div key={it.ItemSeq} onClick={() => selectItem(it)} style={{ padding: '4px 8px', cursor: 'pointer', borderBottom: '1px solid #eee' }}>
                    <span style={{ fontFamily: 'monospace' }}>{it.ItemNo}</span> {it.ItemName} <span style={{ color: '#888', fontSize: 12 }}>{it.Spec}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* 위치 제안 */}
      {selectedItem && suggestions.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>위치 제안 (클릭하여 선택)</label>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {suggestions.map((s, i) => (
              <button key={i} onClick={() => pickSuggestion(s)}
                style={{ padding: '4px 8px', border: '1px solid #999', background: s.source === 'WMS' ? '#e6f2ff' : '#f0f0f0', color: s.source === 'WMS' ? '#000' : '#888' }}>
                {s.source === 'WMS' ? `${s.locationCode} (${s.qty})` : `[SEED] ${s.legacyLocation}`}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 로케이션 입력 */}
      {rule.from && (
        <LocationField label="출발 위치" code={fromCode} setCode={setFromCode} open={fromOpen} setOpen={setFromOpen} candidates={matchLocations(fromCode)} />
      )}
      {rule.to && (
        <LocationField label="도착 위치" code={toCode} setCode={setToCode} open={toOpen} setOpen={setToOpen} candidates={matchLocations(toCode)} />
      )}

      {/* 수량 */}
      <div style={{ marginBottom: 12 }}>
        <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>수량</label>
        <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} style={{ width: 160, padding: 6 }} />
      </div>

      <button onClick={handleSave} disabled={saving} style={{ padding: '8px 20px', fontWeight: 700 }}>
        {saving ? '저장 중...' : '저장'}
      </button>

      {msg && <div style={{ marginTop: 10 }}>{msg}</div>}

      {/* 저장 성공 토스트 + 즉시취소 */}
      {lastSaved && (
        <div style={{ marginTop: 12, padding: 10, border: '1px solid #4a4', background: '#eafbea', display: 'flex', gap: 10, alignItems: 'center' }}>
          <span>{lastSaved.label} — #{lastSaved.transSeq} 저장됨</span>
          {remainingSec > 0 && (
            <button onClick={handleCancelLast}>방금 기록 취소 ({remainingSec}s)</button>
          )}
        </div>
      )}

      {/* PICK 재고부족 예외 다이얼로그 */}
      {exceptionDialog && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
          <div style={{ background: '#fff', padding: 20, width: 420, maxWidth: '90%' }}>
            <h3>재고 부족</h3>
            <p>요청한 수량이 해당 위치의 재고보다 많습니다. 타 위치 재고를 확인하세요.</p>
            {exceptionDialog.alternatives.length > 0 ? (
              <ul>
                {exceptionDialog.alternatives.map((a, i) => (
                  <li key={i}>{a.source === 'WMS' ? `${a.locationCode} — ${a.qty}` : `[SEED] ${a.legacyLocation}`}</li>
                ))}
              </ul>
            ) : <p style={{ color: '#888' }}>타 위치 재고 없음</p>}
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button onClick={handleExceptionReport} style={{ fontWeight: 700 }}>불일치 신고 후 진행</button>
              <button onClick={() => setExceptionDialog(null)}>닫기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function LocationField({ label, code, setCode, open, setOpen, candidates }: {
  label: string; code: string; setCode: (v: string) => void; open: boolean; setOpen: (v: boolean) => void; candidates: LocationRow[];
}) {
  return (
    <div style={{ marginBottom: 12, position: 'relative' }}>
      <label style={{ display: 'block', fontSize: 13, marginBottom: 4 }}>{label}</label>
      <input value={code}
        onChange={(e) => { setCode(e.target.value.toUpperCase()); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="로케이션 코드 직접 입력 또는 검색"
        style={{ width: 280, padding: 6, fontFamily: 'monospace' }} />
      {open && candidates.length > 0 && (
        <div style={{ border: '1px solid #ccc', maxHeight: 180, overflowY: 'auto', position: 'absolute', background: '#fff', zIndex: 10, width: 280 }}>
          {candidates.map((l) => (
            <div key={l.LocationSeq} onClick={() => { setCode(l.LocationCode); setOpen(false); }} style={{ padding: '4px 8px', cursor: 'pointer', borderBottom: '1px solid #eee', fontFamily: 'monospace' }}>
              {l.LocationCode} <span style={{ color: '#888', fontFamily: 'initial', fontSize: 12 }}>{l.Zone}존</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
