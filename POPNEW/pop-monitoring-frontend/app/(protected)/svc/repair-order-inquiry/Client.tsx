'use client';
// 서비스정비지시조회 (PgmSeq 2002633, FrmSIASCustRepairList_evdm)
// 조회 SP: evdm_SSIASCustWorkOrderListQuery (write=N, SELECT 전용 — 실측 확인됨)

import { useCallback, useState } from 'react';
import { fetchRepairOrders, RepairOrderInquiryQuery, RepairOrderRow } from './_lib/api';
// Phase 3 정책 — 기본 조회기간 최근 1개월(롤링) 통일(기존: 기본값 없음 → 전기간 조회가
// 30s 풀 타임아웃 실사고의 원인이던 화면. 전용 120s 풀은 유지하되 기본 기간을 좁힌다)
import { monthAgoIso, todayIso } from '../_lib/query-defaults';

const LABEL = 'shrink-0 text-[12px] font-bold text-[#1b2430]';
const IN = 'h-[26px] rounded-none border border-[#9db6cf] bg-[#eef6fd] px-1.5 text-[12px] outline-none';
const BTN = 'h-[28px] border border-[#9db6cf] bg-white px-4 text-[13px] font-bold disabled:opacity-40';

const EMPTY_FILTER: RepairOrderInquiryQuery = {
  frDate: monthAgoIso(),
  toDate: todayIso(),
  custSeq: '',
  itemNo: '',
  recvNo: '',
  bizUnit: '',
  workOrderDateFr: '',
  workOrderDateTo: '',
  chargeType: '',
  itemSeq: '',
  costType: '',
  lotNo: '',
};

const COLUMNS: { key: keyof RepairOrderRow; label: string; align?: 'right' }[] = [
  { key: 'WorkOrderSeq', label: '지시번호', align: 'right' },
  { key: 'RecvNo', label: '접수번호' },
  { key: 'WorkOrderDate', label: '지시일자' },
  { key: 'LotNo', label: 'LotNo' },
  { key: 'ItemClassName', label: '품목구분명' },
  { key: 'SerialNo', label: '일련번호' },
  { key: 'EmpName', label: '담당자' },
  { key: 'DeptName', label: '부서' },
  { key: 'ItemNo', label: '품번' },
  { key: 'ItemName', label: '품명' },
  { key: 'LaborCost', label: '인건비', align: 'right' },
  { key: 'IsFinish', label: '완료여부', align: 'right' },
  { key: 'FinishDate', label: '완료일자' },
  { key: 'ChargeType', label: '유/무상코드', align: 'right' },
  { key: 'CustName', label: '거래처' },
  { key: 'CustNo', label: '거래처코드' },
  { key: 'WorkOrder', label: '작업내용' },
  { key: 'Remark', label: '비고' },
  { key: 'BizUnitName', label: '사업부문' },
  { key: 'PJTNo', label: '프로젝트번호' },
  { key: 'DelvNo', label: '납품번호' },
  { key: 'DelvEmpName', label: '배송담당자' },
  { key: 'DelvDeptName', label: '배송부서' },
  { key: 'UMCCtrKindName', label: '코스트센터구분' },
  { key: 'CCtrName', label: '코스트센터명' },
  { key: 'CostTypeName', label: '비용구분' },
  { key: 'RecvName', label: '접수자' },
];

export default function Client() {
  const [f, setF] = useState<RepairOrderInquiryQuery>(EMPTY_FILTER);
  const [rows, setRows] = useState<RepairOrderRow[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof RepairOrderInquiryQuery>(k: K, v: RepairOrderInquiryQuery[K]) =>
    setF((prev) => ({ ...prev, [k]: v }));

  const query = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRepairOrders(f);
      setRows(result.rows);
      setTotal(result.total);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [f]);

  return (
    <div className="min-h-screen bg-[#f4f6f9] p-4">
      <h1 className="mb-3 text-[16px] font-bold text-zinc-900">서비스정비지시조회</h1>

      <div className="mb-3 border border-[#9db6cf] bg-white p-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <label className="flex items-center gap-1">
            <span className={LABEL}>완료일자</span>
            <input type="date" className={IN} value={f.frDate} onChange={(e) => set('frDate', e.target.value)} />
            <span className="text-[12px]">~</span>
            <input type="date" className={IN} value={f.toDate} onChange={(e) => set('toDate', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>지시일자</span>
            <input
              type="date"
              className={IN}
              value={f.workOrderDateFr}
              onChange={(e) => set('workOrderDateFr', e.target.value)}
            />
            <span className="text-[12px]">~</span>
            <input
              type="date"
              className={IN}
              value={f.workOrderDateTo}
              onChange={(e) => set('workOrderDateTo', e.target.value)}
            />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>거래처Seq</span>
            <input className={`${IN} w-24`} value={f.custSeq} onChange={(e) => set('custSeq', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>품번</span>
            <input
              className={`${IN} w-32`}
              value={f.itemNo}
              onChange={(e) => set('itemNo', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void query();
              }}
            />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>접수번호</span>
            <input className={`${IN} w-32`} value={f.recvNo} onChange={(e) => set('recvNo', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>LotNo</span>
            <input className={`${IN} w-28`} value={f.lotNo} onChange={(e) => set('lotNo', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>사업부문</span>
            <input className={`${IN} w-16`} value={f.bizUnit} onChange={(e) => set('bizUnit', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>유/무상코드</span>
            <input
              className={`${IN} w-16`}
              value={f.chargeType}
              onChange={(e) => set('chargeType', e.target.value)}
            />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>비용구분코드</span>
            <input className={`${IN} w-16`} value={f.costType} onChange={(e) => set('costType', e.target.value)} />
          </label>
          <label className="flex items-center gap-1">
            <span className={LABEL}>작업명(품목Seq)</span>
            <input className={`${IN} w-20`} value={f.itemSeq} onChange={(e) => set('itemSeq', e.target.value)} />
          </label>
          <button className={BTN} onClick={() => void query()} disabled={loading}>
            {loading ? '조회중…' : '조회'}
          </button>
          {total !== null && <span className="text-[12px] text-zinc-500">총 {total}건</span>}
        </div>
      </div>

      {error && (
        <div className="mb-2 border border-red-300 bg-red-50 px-3 py-2 text-[12px] text-red-700">{error}</div>
      )}

      <div className="overflow-x-auto border border-[#9db6cf] bg-white">
        <table className="w-full min-w-max border-collapse text-[12px]">
          <thead>
            <tr className="bg-[#eef2f7] text-zinc-700">
              {COLUMNS.map((c) => (
                <th key={String(c.key)} className="whitespace-nowrap border-b border-[#9db6cf] px-2 py-1.5 text-left font-bold">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length} className="px-2 py-6 text-center text-zinc-400">
                  {total === null ? '조회 조건을 입력하고 조회 버튼을 누르세요.' : '조회 결과가 없습니다.'}
                </td>
              </tr>
            ) : (
              rows.map((r, i) => (
                <tr key={`${String(r.WorkOrderSeq)}-${i}`} className="border-b border-[#e5eaf0] hover:bg-[#f7fafd]">
                  {COLUMNS.map((c) => (
                    <td
                      key={String(c.key)}
                      className={`whitespace-nowrap px-2 py-1 ${c.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {String(r[c.key] ?? '')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
