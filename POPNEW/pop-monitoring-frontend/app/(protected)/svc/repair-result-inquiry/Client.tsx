'use client';
import { useCallback, useState } from 'react';
import { fetchRepairResultInquiry, type RepairResultInquiryRow } from './_lib/api';
// Phase 3 정책 — 주 기간필터(작업지시일) 기본 최근 1개월(롤링). 완료일 필터는 기본 공란 유지.
import { monthAgoIso, todayIso } from '../_lib/query-defaults';

/** 'YYYY-MM-DD' → 'YYYYMMDD' (SP 필터 형식). 빈 값은 그대로 빈 값. */
function toYmd(dateInput: string): string {
  return dateInput.replace(/-/g, '');
}

function money(n: number | null): string {
  return n == null ? '' : n.toLocaleString();
}

const td: React.CSSProperties = {
  padding: '5px 8px',
  borderBottom: '1px solid #eee',
  whiteSpace: 'nowrap',
};

export default function Client() {
  const [custSeq, setCustSeq] = useState('');
  const [recvNo, setRecvNo] = useState('');
  const [bizUnit, setBizUnit] = useState('');
  const [finishDateFrom, setFinishDateFrom] = useState('');
  const [finishDateTo, setFinishDateTo] = useState('');
  const [workOrderDateFrom, setWorkOrderDateFrom] = useState(monthAgoIso());
  const [workOrderDateTo, setWorkOrderDateTo] = useState(todayIso());

  const [rows, setRows] = useState<RepairResultInquiryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRepairResultInquiry({
        custSeq: custSeq.trim() || undefined,
        recvNo: recvNo.trim() || undefined,
        bizUnit: bizUnit.trim() || undefined,
        finishDateFrom: finishDateFrom ? toYmd(finishDateFrom) : undefined,
        finishDateTo: finishDateTo ? toYmd(finishDateTo) : undefined,
        workOrderDateFrom: workOrderDateFrom ? toYmd(workOrderDateFrom) : undefined,
        workOrderDateTo: workOrderDateTo ? toYmd(workOrderDateTo) : undefined,
      });
      setRows(result.rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : '조회 실패');
      setRows([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, [custSeq, recvNo, bizUnit, finishDateFrom, finishDateTo, workOrderDateFrom, workOrderDateTo]);

  return (
    <div style={{ padding: 16, fontFamily: 'Bahnschrift, system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>서비스정비처리결과조회</h1>
      <p style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>
        AS 정비지시 진행결과 조회 (조회 전용)
      </p>

      {/* 검색조건 */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <label style={{ fontSize: 12, color: '#555' }}>
          고객코드
          <input
            type="number"
            value={custSeq}
            onChange={(e) => setCustSeq(e.target.value)}
            placeholder="전체"
            style={{ width: 90, marginLeft: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: '#555' }}>
          접수번호
          <input
            type="text"
            value={recvNo}
            onChange={(e) => setRecvNo(e.target.value)}
            placeholder="부분일치"
            style={{ width: 140, marginLeft: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: '#555' }}>
          사업장코드
          <input
            type="number"
            value={bizUnit}
            onChange={(e) => setBizUnit(e.target.value)}
            placeholder="전체"
            style={{ width: 90, marginLeft: 4 }}
          />
        </label>
        <label style={{ fontSize: 12, color: '#555' }}>
          완료일
          <input type="date" value={finishDateFrom} onChange={(e) => setFinishDateFrom(e.target.value)} style={{ marginLeft: 4 }} />
        </label>
        <span>~</span>
        <input type="date" value={finishDateTo} onChange={(e) => setFinishDateTo(e.target.value)} />
        <label style={{ fontSize: 12, color: '#555' }}>
          작업지시일
          <input
            type="date"
            value={workOrderDateFrom}
            onChange={(e) => setWorkOrderDateFrom(e.target.value)}
            style={{ marginLeft: 4 }}
          />
        </label>
        <span>~</span>
        <input type="date" value={workOrderDateTo} onChange={(e) => setWorkOrderDateTo(e.target.value)} />
        <button onClick={() => void load()} disabled={loading}>
          {loading ? '조회중…' : '조회'}
        </button>
      </div>

      {error && <div style={{ color: '#c00', marginBottom: 8 }}>⚠ {error}</div>}

      {/* 결과 그리드 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#f3f3f7', textAlign: 'left' }}>
            {[
              '접수번호',
              '고객명',
              '품번',
              '품명',
              '작업지시일',
              '완료일',
              '완료여부',
              '담당자',
              '확정',
              '작업결과',
              '공임',
              '부품금액',
              '비고',
            ].map((h) => (
              <th key={h} style={{ padding: '6px 8px', borderBottom: '1px solid #ddd' }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.workProgressSeq}>
              <td style={td}>{r.recvNo}</td>
              <td style={td}>{r.custName || r.custNameTxt}</td>
              <td style={td}>{r.itemNo}</td>
              <td style={td}>{r.itemName}</td>
              <td style={td}>{r.workOrderDate}</td>
              <td style={td}>{r.finishDate}</td>
              <td style={td}>{r.isFinish === '1' ? '완료' : '미완료'}</td>
              <td style={td}>{r.empName}</td>
              <td style={{ ...td, color: r.confirm === '1' ? '#177245' : undefined }}>
                {r.confirm === '1' ? '확정' : ''}
              </td>
              <td style={td}>{r.workResult}</td>
              <td style={{ ...td, textAlign: 'right' }}>{money(r.laborCost)}</td>
              <td style={{ ...td, textAlign: 'right' }}>{money(r.partAmt)}</td>
              <td style={td}>{r.remark}</td>
            </tr>
          ))}
          {!rows.length && !loading && (
            <tr>
              <td colSpan={13} style={{ ...td, textAlign: 'center', color: '#888' }}>
                {searched ? '데이터 없음' : '검색조건을 입력하고 조회 버튼을 누르세요'}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
