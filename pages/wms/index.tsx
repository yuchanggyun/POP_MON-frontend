// /wms — 홈. 요약 타일(STAGE 잔량·EXCEPTION 7일·오늘 내 기록수) + 내 최근 기록(당일) + 4화면 네비.
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';

type Summary = { stageQty: number; stageItems: number; exceptions7d: number; myTodayCount: number };
type TransRow = {
  transSeq: number; transType: string;
  fromLocationSeq: number | null; fromLocationCode: string | null;
  toLocationSeq: number | null; toLocationCode: string | null;
  itemSeq: number; itemNo: string | null; itemName: string | null;
  lotNo: string; qty: number;
  workDate: string; entryUser: number; entryTime: string; reason: string | null;
  refTransSeq: number | null; cancelled: boolean;
};

const TRANS_LABEL: Record<string, string> = { PUTAWAY: '적치', MOVE: '이동', PICK: '차감', EXCEPTION: '예외신고' };
const CANCELABLE = new Set(['PUTAWAY', 'MOVE', 'PICK']);

const NAV = [
  { href: '/wms', label: '홈' },
  { href: '/wms/entry', label: '기록입력' },
  { href: '/wms/find', label: '위치찾기' },
  { href: '/wms/stock', label: '재고조회' },
  { href: '/wms/locations', label: '로케이션관리' },
];

export default function WmsHome() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [rows, setRows] = useState<TransRow[]>([]);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [cancelingSeq, setCancelingSeq] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/wms/home');
      const j = await r.json();
      if (j.ok) {
        setSummary(j.data.summary);
        setRows(j.data.myToday);
      } else {
        setMsg(`${j.code || 'ERR'}: ${j.error || '조회 실패'}`);
      }
    } catch {
      setMsg('네트워크 오류 — 조회 실패');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function handleCancel(row: TransRow) {
    const reason = window.prompt(`#${row.transSeq} 취소 사유를 입력하세요`);
    if (reason === null) return;
    if (!reason.trim()) { setMsg('취소 사유가 필요합니다'); return; }
    setCancelingSeq(row.transSeq);
    setMsg('');
    try {
      const r = await fetch('/api/wms/trans-save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'cancel', transSeq: row.transSeq, reason, clientReqId: crypto.randomUUID() }),
      });
      const j = await r.json();
      if (j.ok) { setMsg(`#${row.transSeq} 취소되었습니다`); await load(); }
      else setMsg(`${j.code || 'ERR'}: ${j.error || '취소 실패'}`);
    } catch {
      setMsg('네트워크 오류 — 취소 실패');
    } finally {
      setCancelingSeq(null);
    }
  }

  function locLabel(row: TransRow): string {
    const from = row.fromLocationCode ? `${row.fromLocationCode}` : (row.fromLocationSeq ? `#${row.fromLocationSeq}` : '');
    const to = row.toLocationCode ? `${row.toLocationCode}` : (row.toLocationSeq ? `#${row.toLocationSeq}` : '');
    if (from && to) return `${from} → ${to}`;
    return from || to || '-';
  }

  return (
    <div style={{ padding: 16, maxWidth: 720 }}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>WMS 홈</title>
      </Head>

      <h1>WMS 홈 (782 부품배관창고)</h1>

      <nav style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        {NAV.map((n) => (
          <Link key={n.href} href={n.href}
            style={{ padding: '6px 14px', border: '1px solid #999', background: n.href === '/wms' ? '#333' : '#eee', color: n.href === '/wms' ? '#fff' : '#000', textDecoration: 'none' }}>
            {n.label}
          </Link>
        ))}
      </nav>

      {/* 요약 타일 */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
        <Tile label="STAGE 잔량" value={summary ? `${summary.stageQty}` : '-'} sub={summary ? `${summary.stageItems}품목` : ''} />
        <Tile label="예외신고 (최근 7일)" value={summary ? `${summary.exceptions7d}` : '-'} sub="건" />
        <Tile label="오늘 내 기록" value={summary ? `${summary.myTodayCount}` : '-'} sub="건" />
      </div>

      {msg && <div style={{ marginBottom: 12, padding: 8, background: '#fff3cd', border: '1px solid #e0c060' }}>{msg}</div>}

      <h2 style={{ fontSize: 16 }}>내 최근 기록 (당일)</h2>
      {loading ? (
        <p style={{ color: '#888' }}>불러오는 중...</p>
      ) : rows.length === 0 ? (
        <p style={{ color: '#888' }}>오늘 기록이 없습니다</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {rows.map((row) => (
            <div key={row.transSeq}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px',
                border: '1px solid #ddd', background: row.cancelled ? '#f5f5f5' : '#fff',
                textDecoration: row.cancelled ? 'line-through' : 'none', color: row.cancelled ? '#999' : '#000',
              }}>
              <span style={{ fontSize: 12, color: '#888', minWidth: 40 }}>#{row.transSeq}</span>
              <span style={{ fontWeight: 700, minWidth: 56 }}>{TRANS_LABEL[row.transType] || row.transType}</span>
              <span style={{ fontFamily: 'monospace' }}>{row.itemNo || `#${row.itemSeq}`}</span>
              <span style={{ flex: 1, color: '#555', fontSize: 13 }}>{row.itemName}</span>
              <span style={{ fontFamily: 'monospace', fontSize: 13 }}>{locLabel(row)}</span>
              <span>{row.qty}</span>
              <span style={{ fontSize: 12, color: '#888' }}>{row.entryTime ? String(row.entryTime).slice(11, 19) : ''}</span>
              {row.cancelled && <span style={{ fontSize: 12 }}>(취소됨)</span>}
              {row.refTransSeq != null && <span style={{ fontSize: 12, color: '#a55' }}>정정 · 원거래 #{row.refTransSeq}</span>}
              {!row.cancelled && row.refTransSeq == null && CANCELABLE.has(row.transType) && (
                <button onClick={() => handleCancel(row)} disabled={cancelingSeq === row.transSeq} style={{ marginLeft: 'auto' }}>
                  {cancelingSeq === row.transSeq ? '취소 중...' : '취소'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div style={{ border: '1px solid #999', padding: '10px 16px', minWidth: 140 }}>
      <div style={{ fontSize: 12, color: '#666' }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700 }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: '#888' }}>{sub}</div>}
    </div>
  );
}
