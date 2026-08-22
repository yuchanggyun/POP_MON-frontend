// /wms/locations — 로케이션 마스터 관리 + 라벨 인쇄(QR 병기).
import { useCallback, useEffect, useMemo, useState } from 'react';
// @ts-ignore - qrcode 패키지에 타입 선언 없음
import QRCode from 'qrcode';

type Row = { LocationSeq: number; LocationCode: string; Zone: string; Rack: string; Cell: string; LevelNo: string; LocationType: number; Status: number; SortOrder: number };
const STATUS_LABEL: Record<number, string> = { 0: '초안', 1: '확정', 9: '폐기' };
const TYPE_LABEL: Record<number, string> = { 1: '보관', 2: '피킹', 3: '불량', 4: 'STAGE' };

export default function WmsLocations() {
  const [rows, setRows] = useState<Row[]>([]);
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [form, setForm] = useState({ zone: '', rack: '', cell: '', levelNo: '0', locationType: 1 });
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    const q = new URLSearchParams({ whSeq: '782' });
    if (zone) q.set('zone', zone);
    if (status !== '') q.set('status', status);
    const r = await fetch(`/api/wms/locations?${q}`);
    const j = await r.json();
    if (j.ok) setRows(j.data.rows);
    else setMsg(j.ok ? '' : `${j.code || 'ERR'}: ${j.error || '조회 실패'}`);
  }, [zone, status]);
  useEffect(() => { load(); }, [load]);

  const zones = useMemo(() => [...new Set(rows.map(r => r.Zone))].sort(), [rows]);

  async function submit() {
    const r = await fetch('/api/wms/locations-save', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ whSeq: 782, ...form }),
    });
    const j = await r.json();
    setMsg(j.ok ? `생성됨 #${j.data.locationSeq}` : `${j.code}: ${j.error}`);
    if (j.ok) load();
  }

  const printRows = rows.filter(r => sel.has(r.LocationSeq));
  return (
    <div style={{ padding: 16 }}>
      <h1 className="print-hide">로케이션 마스터 (782 부품배관창고)</h1>
      <div className="print-hide" style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <select value={zone} onChange={e => setZone(e.target.value)}>
          <option value="">전체 Zone</option>{zones.map(z => <option key={z}>{z}</option>)}
        </select>
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">전체 상태</option><option value="0">초안</option><option value="1">확정</option><option value="9">폐기</option>
        </select>
        <button onClick={() => window.print()} disabled={sel.size === 0}>선택 라벨 인쇄 ({sel.size})</button>
        <span>{msg}</span>
      </div>
      <div className="print-hide" style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {(['zone', 'rack', 'cell', 'levelNo'] as const).map(k => (
          <input key={k} placeholder={k} value={(form as any)[k]} style={{ width: 70 }}
            onChange={e => setForm({ ...form, [k]: e.target.value.toUpperCase() })} />
        ))}
        <select value={form.locationType} onChange={e => setForm({ ...form, locationType: Number(e.target.value) })}>
          {Object.entries(TYPE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <button onClick={submit}>신설</button>
      </div>
      <table className="print-hide" style={{ borderCollapse: 'collapse', fontSize: 13 }}>
        <thead><tr>{['', '코드', 'Zone', 'Rack', 'Cell', '단', '유형', '상태'].map(h => <th key={h} style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.LocationSeq}>
              <td style={{ border: '1px solid #ccc', padding: '2px 6px' }}>
                <input type="checkbox" checked={sel.has(r.LocationSeq)}
                  onChange={e => { const s = new Set(sel); e.target.checked ? s.add(r.LocationSeq) : s.delete(r.LocationSeq); setSel(s); }} />
              </td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px', fontFamily: 'monospace' }}>{r.LocationCode}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{r.Zone}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{r.Rack}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{r.Cell}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{r.LevelNo}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{TYPE_LABEL[r.LocationType]}</td>
              <td style={{ border: '1px solid #ccc', padding: '2px 8px' }}>{STATUS_LABEL[r.Status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* 라벨 시트 — 인쇄 시에만 표시. 100x50mm 라벨 기준 큰 텍스트 + QR */}
      <div className="label-sheet">
        {printRows.map(r => (
          <div key={r.LocationSeq} className="label">
            <div className="label-row">
              <QrImg text={r.LocationCode} />
              <div>
                <div className="label-code">{r.LocationCode}</div>
                <div className="label-sub">{r.Zone}존 · 렉{r.Rack} · {r.Cell} · {r.LevelNo}단</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      <style jsx>{`
        .label-sheet { display: none; }
        @media print {
          .print-hide { display: none !important; }
          .label-sheet { display: block; }
          .label { width: 100mm; height: 50mm; border: 1px dashed #999; padding: 6mm;
                   page-break-inside: avoid; display: flex; flex-direction: column; justify-content: center; }
          .label-row { display: flex; gap: 6mm; align-items: center; }
          .label-code { font-family: monospace; font-size: 26pt; font-weight: bold; }
          .label-sub { font-size: 12pt; margin-top: 4mm; }
        }
      `}</style>
    </div>
  );
}

function QrImg({ text }: { text: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { QRCode.toDataURL(text, { margin: 0, width: 120 }).then(setSrc); }, [text]);
  return src ? <img src={src} alt={text} style={{ width: '28mm', height: '28mm' }} /> : null;
}
