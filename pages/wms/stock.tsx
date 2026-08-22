// /wms/stock — 로케이션 재고·이력 조회. 필터(Zone·로케이션 코드·품목) → 재고 테이블 → 행 클릭 → 이력 패널.
// 타인 거래 취소 버튼은 두지 않는다 — 본인·당일 정정만 이 화면 범위(스펙 P6). 타인 정정은 M3(SoD)와 함께 이월.
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';

type ItemRow = { ItemSeq: number; ItemNo: string; ItemName: string; Spec: string };
type LocationRow = { LocationSeq: number; LocationCode: string; Zone: string; Rack: string; Cell: string; LevelNo: string; LocationType: number; Status: number; SortOrder: number };
type StockRow = {
  LocationSeq: number; LocationCode: string; Zone: string;
  ItemSeq: number; ItemNo: string | null; ItemName: string | null;
  LotNo: string; Qty: number; LastDateTime: string;
};
type TransRow = {
  TransSeq: number; TransType: string;
  FromLocationSeq: number | null; ToLocationSeq: number | null;
  ItemSeq: number; LotNo: string; SerialNo: string; Qty: number;
  WorkDate: string; EntryUser: number; EntryTime: string; DeviceInfo: string | null;
  Reason: string | null; RefTransSeq: number | null;
};

const TRANS_LABEL: Record<string, string> = { PUTAWAY: '적치', MOVE: '이동', PICK: '차감', COUNT_ADJ: '실사조정', EXCEPTION: '예외신고' };

const NAV = [
  { href: '/wms', label: '홈' },
  { href: '/wms/entry', label: '기록입력' },
  { href: '/wms/find', label: '위치찾기' },
  { href: '/wms/stock', label: '재고조회' },
  { href: '/wms/locations', label: '로케이션관리' },
];

export default function WmsStock() {
  const [locations, setLocations] = useState<LocationRow[]>([]);

  const [zone, setZone] = useState('');
  const [codeFilter, setCodeFilter] = useState('');

  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<ItemRow[]>([]);
  const [selectedItem, setSelectedItem] = useState<ItemRow | null>(null);

  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [stockLoading, setStockLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const [selected, setSelected] = useState<StockRow | null>(null);
  const [transRows, setTransRows] = useState<TransRow[]>([]);
  const [transLoading, setTransLoading] = useState(false);
  const [transMsg, setTransMsg] = useState('');

  // 전체 로케이션(Zone 옵션·From/To 코드 해석용) — 782 부품배관창고, 상태 무관(이력 코드 해석엔 폐기분도 필요)
  const loadLocations = useCallback(async () => {
    const r = await fetch('/api/wms/locations?whSeq=782');
    const j = await r.json();
    if (j.ok) setLocations(j.data.rows);
  }, []);
  useEffect(() => { loadLocations(); }, [loadLocations]);

  const zones = useMemo(() => Array.from(new Set(locations.map((l) => l.Zone))).sort(), [locations]);
  const locationCodeBySeq = useMemo(() => {
    const m = new Map<number, string>();
    for (const l of locations) m.set(l.LocationSeq, l.LocationCode);
    return m;
  }, [locations]);

  // 재고 조회 — Zone·품목은 서버 필터, 로케이션 코드는 클라 필터(서버는 locationSeq만 받음)
  const loadStock = useCallback(async () => {
    setStockLoading(true);
    setMsg('');
    try {
      const q = new URLSearchParams();
      if (zone) q.set('zone', zone);
      if (selectedItem) q.set('itemSeq', String(selectedItem.ItemSeq));
      const r = await fetch(`/api/wms/stock?${q}`);
      const j = await r.json();
      if (j.ok) setStockRows(j.data.rows);
      else setMsg(`${j.code || 'ERR'}: ${j.error || '조회 실패'}`);
    } catch {
      setMsg('네트워크 오류 — 조회 실패');
    } finally {
      setStockLoading(false);
    }
  }, [zone, selectedItem]);
  useEffect(() => { loadStock(); }, [loadStock]);

  // 품목 검색 — 300ms 디바운스 (entry.tsx와 동일 패턴)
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

  function selectItem(row: ItemRow) {
    setSelectedItem(row);
    setItemQuery('');
    setItemResults([]);
  }
  function clearItem() {
    setSelectedItem(null);
  }

  const visibleRows = useMemo(() => {
    const c = codeFilter.trim().toUpperCase();
    if (!c) return stockRows;
    return stockRows.filter((r) => r.LocationCode.toUpperCase().includes(c));
  }, [stockRows, codeFilter]);

  async function selectRow(row: StockRow) {
    setSelected(row);
    setTransLoading(true);
    setTransMsg('');
    try {
      const q = new URLSearchParams({ locationSeq: String(row.LocationSeq), itemSeq: String(row.ItemSeq) });
      const r = await fetch(`/api/wms/trans?${q}`);
      const j = await r.json();
      if (j.ok) setTransRows(j.data.rows);
      else setTransMsg(`${j.code || 'ERR'}: ${j.error || '조회 실패'}`);
    } catch {
      setTransMsg('네트워크 오류 — 조회 실패');
    } finally {
      setTransLoading(false);
    }
  }

  function locLabel(row: TransRow): string {
    const from = row.FromLocationSeq != null ? (locationCodeBySeq.get(row.FromLocationSeq) || `#${row.FromLocationSeq}`) : '';
    const to = row.ToLocationSeq != null ? (locationCodeBySeq.get(row.ToLocationSeq) || `#${row.ToLocationSeq}`) : '';
    if (from && to) return `${from} → ${to}`;
    return from || to || '-';
  }

  return (
    <div style={{ padding: 16, maxWidth: 900 }}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>WMS 재고조회</title>
      </Head>

      <h1>로케이션 재고·이력 (782 부품배관창고)</h1>

      <nav style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href}
            style={{ padding: '6px 14px', border: '1px solid #999', background: n.href === '/wms/stock' ? '#333' : '#eee', color: n.href === '/wms/stock' ? '#fff' : '#000', textDecoration: 'none' }}>
            {n.label}
          </Link>
        ))}
      </nav>

      {/* 필터 */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginBottom: 12, flexWrap: 'wrap' }}>
        <select value={zone} onChange={(e) => setZone(e.target.value)} style={{ padding: 6 }}>
          <option value="">전체 Zone</option>
          {zones.map((z) => <option key={z} value={z}>{z}</option>)}
        </select>
        <input value={codeFilter} onChange={(e) => setCodeFilter(e.target.value.toUpperCase())}
          placeholder="로케이션 코드 포함 검색" style={{ padding: 6, width: 200, fontFamily: 'monospace' }} />

        <div style={{ position: 'relative' }}>
          {selectedItem ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #999', padding: '5px 8px' }}>
              <span style={{ fontFamily: 'monospace' }}>{selectedItem.ItemNo}</span>
              <span>{selectedItem.ItemName}</span>
              <button onClick={clearItem}>해제</button>
            </div>
          ) : (
            <>
              <input value={itemQuery} onChange={(e) => setItemQuery(e.target.value)} placeholder="품번/품명 2자 이상 검색" style={{ padding: 6, width: 220 }} />
              {itemResults.length > 0 && (
                <div style={{ border: '1px solid #ccc', maxHeight: 220, overflowY: 'auto', position: 'absolute', background: '#fff', zIndex: 10, width: 260 }}>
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
      </div>

      {msg && <div style={{ marginBottom: 12, padding: 8, background: '#fff3cd', border: '1px solid #e0c060' }}>{msg}</div>}

      {/* 재고 테이블 */}
      {stockLoading ? (
        <p style={{ color: '#888' }}>불러오는 중...</p>
      ) : visibleRows.length === 0 ? (
        <p style={{ color: '#888' }}>조건에 맞는 재고가 없습니다</p>
      ) : (
        <table style={{ borderCollapse: 'collapse', fontSize: 13, marginBottom: 20, width: '100%' }}>
          <thead>
            <tr>
              {['로케이션', 'Zone', '품번', '품명', 'Lot', '수량', '최종변경'].map((h) => (
                <th key={h} style={{ border: '1px solid #ccc', padding: '4px 8px', textAlign: 'left', background: '#f5f5f5' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const isSel = selected && selected.LocationSeq === row.LocationSeq && selected.ItemSeq === row.ItemSeq;
              return (
                <tr key={`${row.LocationSeq}-${row.ItemSeq}-${row.LotNo}`} onClick={() => selectRow(row)}
                  style={{ cursor: 'pointer', background: isSel ? '#e6f2ff' : '#fff' }}>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px', fontFamily: 'monospace' }}>{row.LocationCode}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px' }}>{row.Zone}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px', fontFamily: 'monospace' }}>{row.ItemNo}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px' }}>{row.ItemName}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px' }}>{row.LotNo || '-'}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px' }}>{row.Qty}</td>
                  <td style={{ border: '1px solid #ccc', padding: '3px 8px', fontSize: 12, color: '#666' }}>{row.LastDateTime ? String(row.LastDateTime).slice(0, 19).replace('T', ' ') : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* 이력 패널 — 선택한 재고 행(로케이션×품목)의 수불 이력 */}
      {selected && (
        <div style={{ borderTop: '2px solid #333', paddingTop: 12 }}>
          <h2 style={{ fontSize: 16 }}>
            이력 — {selected.LocationCode} / {selected.ItemNo} {selected.ItemName}
          </h2>
          {transMsg && <div style={{ marginBottom: 8, padding: 8, background: '#fff3cd', border: '1px solid #e0c060' }}>{transMsg}</div>}
          {transLoading ? (
            <p style={{ color: '#888' }}>불러오는 중...</p>
          ) : transRows.length === 0 ? (
            <p style={{ color: '#888' }}>이력이 없습니다</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {transRows.map((row) => (
                <div key={row.TransSeq}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', border: '1px solid #ddd', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: '#888', minWidth: 40 }}>#{row.TransSeq}</span>
                  <span style={{ fontWeight: 700, minWidth: 56 }}>{TRANS_LABEL[row.TransType] || row.TransType}</span>
                  <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{locLabel(row)}</span>
                  <span>{row.Qty}</span>
                  <span style={{ fontSize: 12, color: '#888' }}>{row.WorkDate ? String(row.WorkDate).slice(0, 10) : ''}</span>
                  <span style={{ fontSize: 12, color: '#888' }}>{row.EntryTime ? String(row.EntryTime).slice(0, 19).replace('T', ' ') : ''}</span>
                  <span style={{ fontSize: 12, color: '#888' }}>작업자 #{row.EntryUser}</span>
                  {row.Reason && <span style={{ fontSize: 12, color: '#a55' }}>사유: {row.Reason}</span>}
                  {row.RefTransSeq != null && <span style={{ fontSize: 12, color: '#a55' }}>정정 · 원거래 #{row.RefTransSeq}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
