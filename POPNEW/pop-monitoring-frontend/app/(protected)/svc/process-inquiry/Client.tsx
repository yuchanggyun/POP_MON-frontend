// app/(protected)/svc/process-inquiry/Client.tsx
// 서비스처리조회_evdm (PgmSeq 2002639) 웹 재현 — 조회 전용
// 원 SP EVDM_SSIASCustProcQuery2는 실테이블 UPDATE 부작용이 있어 EXEC 대신
// 최종 SELECT를 파라미터화 쿼리로 이식(B-2 경로). 상세는 svc-2x-process-inquiry-report.md 참조.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { fetchRows, type ProcessInquiryQuery, type ProcessInquiryRow } from './_lib/api';

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function compact(dateInput: string): string {
  return dateInput.replaceAll('-', '');
}
// Phase 3 정책 — 기본 조회기간 최근 1개월(롤링) 통일(기존 90일 → 1개월)
function defaultFrom(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return ymd(d);
}
function defaultTo(): string {
  return ymd(new Date());
}

const th: React.CSSProperties = {
  padding: '6px 8px',
  borderBottom: '1px solid #ddd',
  whiteSpace: 'nowrap',
  textAlign: 'left',
  position: 'sticky',
  top: 0,
  background: '#f3f3f7',
};
const td: React.CSSProperties = {
  padding: '5px 8px',
  borderBottom: '1px solid #eee',
  whiteSpace: 'nowrap',
};

const COLUMNS: { key: keyof ProcessInquiryRow; label: string; align?: 'right' }[] = [
  { key: 'procNo', label: '처리번호' },
  { key: 'recvNo', label: '접수번호' },
  { key: 'procDate', label: '처리일자' },
  { key: 'procStateName', label: '처리상태' },
  { key: 'custName', label: '고객명' },
  { key: 'itemNo', label: '품번' },
  { key: 'itemName', label: '품명' },
  { key: 'serialNo', label: '호기' },
  { key: 'lotNo', label: 'LotNo' },
  { key: 'asHClassName', label: 'AS대분류' },
  { key: 'asMClassName', label: 'AS중분류' },
  { key: 'asLClassName', label: 'AS소분류' },
  { key: 'asProcName', label: 'AS구분' },
  { key: 'umCostTypeName', label: '비용유형' },
  { key: 'procDeptName', label: '처리부서' },
  { key: 'procEmpName', label: '처리자' },
  { key: 'bizUnitName', label: '사업장' },
  { key: 'repairTime', label: '수리시간', align: 'right' },
  { key: 'asCause', label: '고장현상' },
  { key: 'asMeasure', label: '조치내용' },
  { key: 'remark', label: '비고' },
];

export default function Client() {
  const [recvNo, setRecvNo] = useState('');
  const [procNo, setProcNo] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [itemNo, setItemNo] = useState('');
  const [itemName, setItemName] = useState('');
  const [lotNo, setLotNo] = useState('');
  const [from, setFrom] = useState(defaultFrom());
  const [to, setTo] = useState(defaultTo());

  const [rows, setRows] = useState<ProcessInquiryRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const query: ProcessInquiryQuery = {
      recvNo: recvNo || undefined,
      procNo: procNo || undefined,
      serialNo: serialNo || undefined,
      itemNo: itemNo || undefined,
      itemName: itemName || undefined,
      lotNo: lotNo || undefined,
      procDateFrom: from ? compact(from) : undefined,
      procDateTo: to ? compact(to) : undefined,
    };
    try {
      const res = await fetchRows(query);
      setRows(res.rows);
      setTotal(res.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : '조회 실패');
    } finally {
      setLoading(false);
    }
  }, [recvNo, procNo, serialNo, itemNo, itemName, lotNo, from, to]);

  useEffect(() => {
    void load(); // 최초 1회 (기본: 최근 90일)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ padding: 16, fontFamily: 'Bahnschrift, system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>서비스처리조회</h1>

      {/* 필터바 */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <input
          placeholder="접수번호"
          value={recvNo}
          onChange={(e) => setRecvNo(e.target.value)}
          style={{ width: 120 }}
        />
        <input
          placeholder="처리번호"
          value={procNo}
          onChange={(e) => setProcNo(e.target.value)}
          style={{ width: 120 }}
        />
        <input
          placeholder="호기(SerialNo)"
          value={serialNo}
          onChange={(e) => setSerialNo(e.target.value)}
          style={{ width: 120 }}
        />
        <input
          placeholder="품번"
          value={itemNo}
          onChange={(e) => setItemNo(e.target.value)}
          style={{ width: 120 }}
        />
        <input
          placeholder="품명"
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          style={{ width: 140 }}
        />
        <input placeholder="LotNo" value={lotNo} onChange={(e) => setLotNo(e.target.value)} style={{ width: 100 }} />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span>~</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <button onClick={() => void load()} disabled={loading}>
          {loading ? '조회중…' : '조회'}
        </button>
      </div>

      {error && <div style={{ color: '#c00', marginBottom: 8 }}>⚠ {error}</div>}
      <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>총 {total.toLocaleString()}건</div>

      <div style={{ overflowX: 'auto', maxHeight: '75vh', overflowY: 'auto', border: '1px solid #eee' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} style={{ ...th, textAlign: c.align === 'right' ? 'right' : 'left' }}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.procSeq}>
                {COLUMNS.map((c) => (
                  <td key={c.key} style={{ ...td, textAlign: c.align === 'right' ? 'right' : 'left' }}>
                    {String(r[c.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
            {!rows.length && !loading && (
              <tr>
                <td colSpan={COLUMNS.length} style={{ ...td, textAlign: 'center', color: '#888' }}>
                  데이터 없음
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
