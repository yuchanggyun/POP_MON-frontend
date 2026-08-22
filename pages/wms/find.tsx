// /wms/find — 품목 위치 찾기. 품목 검색(entry.tsx와 동일 자동완성) → 위치 카드 목록(반응형, 모바일 조회 겸용).
import Head from 'next/head';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type ItemRow = { ItemSeq: number; ItemNo: string; ItemName: string; Spec: string };
type LocRow =
  | { source: 'WMS'; locationSeq: number; locationCode: string; qty: number; lotNo: string }
  | { source: 'SEED'; legacyLocation: string };

export default function WmsFind() {
  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState<ItemRow[]>([]);
  const [selectedItem, setSelectedItem] = useState<ItemRow | null>(null);
  const [locations, setLocations] = useState<LocRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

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

  // 품목 선택 시 위치 카드 로드
  useEffect(() => {
    if (!selectedItem) { setLocations([]); return; }
    (async () => {
      setLoading(true);
      setMsg('');
      try {
        const r = await fetch(`/api/wms/item-lookup?itemSeq=${selectedItem.ItemSeq}`);
        const j = await r.json();
        if (j.ok) setLocations(j.data.rows);
        else { setLocations([]); setMsg(`${j.code || 'ERR'}: ${j.error || '조회 실패'}`); }
      } catch {
        setLocations([]);
        setMsg('네트워크 오류 — 조회 실패');
      } finally {
        setLoading(false);
      }
    })();
  }, [selectedItem]);

  function selectItem(row: ItemRow) {
    setSelectedItem(row);
    setItemQuery('');
    setItemResults([]);
  }
  function clearItem() {
    setSelectedItem(null);
    setLocations([]);
    setMsg('');
  }

  return (
    <div style={{ padding: 16, maxWidth: 520, margin: '0 auto' }}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>품목 위치 찾기 — WMS</title>
      </Head>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <Link href="/wms" style={{ fontSize: 14 }}>← 홈</Link>
        <h1 style={{ fontSize: 20, margin: 0 }}>품목 위치 찾기</h1>
      </div>

      {/* 품목 검색 */}
      <div style={{ marginBottom: 16, position: 'relative' }}>
        {selectedItem ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', border: '1px solid #999', padding: '10px 12px', borderRadius: 6 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 700 }}>{selectedItem.ItemNo}</div>
              <div style={{ fontSize: 14 }}>{selectedItem.ItemName} <span style={{ color: '#888', fontSize: 12 }}>{selectedItem.Spec}</span></div>
            </div>
            <button onClick={clearItem} style={{ padding: '10px 16px', minHeight: 44 }}>변경</button>
          </div>
        ) : (
          <>
            <input
              value={itemQuery}
              onChange={(e) => setItemQuery(e.target.value)}
              placeholder="품번/품명 2자 이상 입력"
              style={{ width: '100%', padding: 12, fontSize: 16, minHeight: 44, boxSizing: 'border-box' }}
            />
            {itemResults.length > 0 && (
              <div style={{ border: '1px solid #ccc', maxHeight: 300, overflowY: 'auto', position: 'absolute', background: '#fff', zIndex: 10, width: '100%' }}>
                {itemResults.map((it) => (
                  <div key={it.ItemSeq} onClick={() => selectItem(it)}
                    style={{ padding: '10px 12px', minHeight: 44, cursor: 'pointer', borderBottom: '1px solid #eee', display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{it.ItemNo}</span>
                    <span style={{ fontSize: 13 }}>{it.ItemName} <span style={{ color: '#888', fontSize: 12 }}>{it.Spec}</span></span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {msg && <div style={{ marginBottom: 12, padding: 8, background: '#fff3cd', border: '1px solid #e0c060' }}>{msg}</div>}

      {/* 위치 카드 목록 — 세로 스택(반응형) */}
      {selectedItem && (
        <div>
          <h2 style={{ fontSize: 15, color: '#555', marginBottom: 8 }}>보관 위치</h2>
          {loading ? (
            <p style={{ color: '#888' }}>조회 중...</p>
          ) : locations.length === 0 ? (
            <p style={{ color: '#888' }}>보관 위치 정보가 없습니다</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {locations.map((loc, i) => (
                loc.source === 'WMS' ? (
                  <div key={i} style={{ border: '2px solid #2b6fd6', borderRadius: 8, padding: '14px 16px', background: '#eef5ff' }}>
                    <div style={{ fontSize: 24, fontWeight: 800, fontFamily: 'monospace', color: '#1a4fa0' }}>{loc.locationCode}</div>
                    <div style={{ display: 'flex', gap: 16, marginTop: 6, fontSize: 15 }}>
                      <span>수량 <b style={{ fontSize: 20 }}>{loc.qty}</b></span>
                      {loc.lotNo && <span style={{ color: '#555' }}>LOT {loc.lotNo}</span>}
                    </div>
                  </div>
                ) : (
                  <div key={i} style={{ border: '1px solid #ccc', borderRadius: 8, padding: '12px 16px', background: '#f5f5f5', color: '#888' }}>
                    <span style={{ fontSize: 11, border: '1px solid #aaa', borderRadius: 4, padding: '1px 6px', marginRight: 8 }}>legacy</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 16 }}>{loc.legacyLocation}</span>
                  </div>
                )
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
