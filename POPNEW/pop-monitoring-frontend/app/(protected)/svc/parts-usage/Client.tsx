'use client';

// app/(protected)/svc/parts-usage/Client.tsx
// 서비스처리부품사용내역 조회 (PgmSeq 2003384, 조회전용)
// 조회 SP EVDM_SSIASCustProcItemListQuery — 접수일자 미지정 시 SP가 당일로 기본값 처리하므로
// 화면 기본값을 최근 30일로 넓혀 첫 진입 시 빈 결과를 방지한다.

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { fetchPartsUsage, type PartsUsageRow } from './_lib/api';
import { monthAgoYmd } from '../_lib/query-defaults';

const INK = '#16222f';
const LINE = '#d8e0e9';
const ZEBRA_BG = '#f2f7fc';
const NUM_FONT = "Bahnschrift, 'Segoe UI', Pretendard, sans-serif";
const HEADER_TH =
  'border border-[#c9d4e0] bg-[#eef3f8] px-2 py-1 text-center text-[11.5px] font-bold text-[#33445a] whitespace-nowrap';
const CELL_TD = 'border border-[#e1e8f0] px-2 py-[3px] text-[12.5px]';
const INPUT_CLS =
  'h-[30px] rounded-[3px] border border-[#c3cedb] bg-white px-2 text-[12.5px] text-[#16222f] placeholder:text-[#9aa7b6] focus:outline-none focus:ring-1 focus:ring-[#1e5fb4]';
const LABEL_CLS = 'text-[11.5px] font-bold text-[#5b6b7c]';

function ymd(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function fmtYmd(v: string | null): string {
  if (!v) return '-';
  const digits = v.replace(/\D/g, '');
  return /^\d{8}/.test(digits)
    ? `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`
    : v;
}

/** QryType 1=이동요청(부품이동), 2=출하의뢰 — 원 SP 주석 기준 */
const qryTypeLabel = (t: number): string => (t === 2 ? '출하의뢰' : t === 1 ? '이동요청' : String(t));

/** 원천 컬럼 다수가 고정폭 CHAR 기원(뒤공백) — 표시 전 트리밍 (2026-07-24 라이브 실측) */
const trimOr = (v: string | null, fallback = '-'): string => {
  const t = (v ?? '').trim();
  return t === '' ? fallback : t;
};

type FormState = {
  recvNo: string;
  recvDateFr: string;
  recvDateTo: string;
  itemNo: string;
  serialNo: string;
  lotNo: string;
};

const initialForm: FormState = {
  recvNo: '',
  // Phase 3 정책 — 기본 조회기간 최근 1개월(롤링) 통일
  recvDateFr: monthAgoYmd(),
  recvDateTo: ymd(0),
  itemNo: '',
  serialNo: '',
  lotNo: '',
};

export default function Client() {
  const searchParams = useSearchParams();
  const apiBase = searchParams.get('apiBase');

  const [form, setForm] = useState<FormState>(initialForm);
  const [query, setQuery] = useState<FormState>(initialForm);

  const rowsQ = useQuery({
    queryKey: ['svc-parts-usage', query, apiBase],
    queryFn: () => fetchPartsUsage(query, apiBase),
  });

  const rows = useMemo(() => rowsQ.data?.rows ?? [], [rowsQ.data]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery(form);
  };

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <div className="min-h-screen bg-[#f6f8fb] text-slate-900">
      <div className="px-5 py-3" style={{ background: INK }}>
        <div className="flex items-baseline gap-3">
          <h1 className="text-[19px] font-black tracking-tight text-white">
            서비스처리부품사용내역
          </h1>
          <span className="text-[12px] text-slate-300">
            접수번호/일자 기준 부품 사용(이동요청·출하의뢰) 조회
          </span>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b bg-white px-5 py-3"
        style={{ borderColor: LINE }}
      >
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>접수일자(From)</span>
          <input
            className={INPUT_CLS}
            type="date"
            value={
              form.recvDateFr.length === 8
                ? `${form.recvDateFr.slice(0, 4)}-${form.recvDateFr.slice(4, 6)}-${form.recvDateFr.slice(6, 8)}`
                : ''
            }
            onChange={(e) => setForm((f) => ({ ...f, recvDateFr: e.target.value.replace(/-/g, '') }))}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>접수일자(To)</span>
          <input
            className={INPUT_CLS}
            type="date"
            value={
              form.recvDateTo.length === 8
                ? `${form.recvDateTo.slice(0, 4)}-${form.recvDateTo.slice(4, 6)}-${form.recvDateTo.slice(6, 8)}`
                : ''
            }
            onChange={(e) => setForm((f) => ({ ...f, recvDateTo: e.target.value.replace(/-/g, '') }))}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>접수번호</span>
          <input className={INPUT_CLS} value={form.recvNo} onChange={set('recvNo')} placeholder="앞자리 일치" />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>품번</span>
          <input className={INPUT_CLS} value={form.itemNo} onChange={set('itemNo')} placeholder="앞자리 일치" />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>Serial No</span>
          <input className={INPUT_CLS} value={form.serialNo} onChange={set('serialNo')} />
        </label>
        <label className="flex flex-col gap-1">
          <span className={LABEL_CLS}>Lot No</span>
          <input className={INPUT_CLS} value={form.lotNo} onChange={set('lotNo')} placeholder="앞자리 일치" />
        </label>
        <button
          type="submit"
          className="h-[30px] rounded-[3px] bg-[#1e5fb4] px-4 text-[12.5px] font-bold text-white shadow-[0_1px_3px_rgba(30,95,180,0.35)] hover:bg-[#184a8c]"
        >
          조회
        </button>
        <span className="ml-auto text-[11.5px] text-[#5b6b7c]">
          {rowsQ.isFetching
            ? '조회 중…'
            : rowsQ.isError
              ? '조회 오류 — 조건을 확인 후 다시 시도하세요'
              : rowsQ.data
                ? `${rowsQ.data.total}건`
                : ''}
        </span>
      </form>

      {rowsQ.isLoading ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">조회 중입니다…</div>
      ) : rowsQ.isError ? (
        <div className="mx-5 mt-4 rounded-[4px] border border-[#f0b4ac] bg-[#fdf1ef] px-4 py-2.5 text-[13px] text-[#8a2c1f]">
          조회 중 오류가 발생했습니다. 조건을 확인한 뒤 다시 조회해 주세요.
        </div>
      ) : rows.length === 0 ? (
        <div className="px-5 py-16 text-center text-[14px] text-[#5b6b7c]">
          조회 결과가 없습니다. 접수일자 범위를 넓혀 다시 조회해 보세요.
        </div>
      ) : (
        <div className="px-5 py-4">
          <div className="max-h-[70vh] overflow-y-auto">
            <table className="w-full border-collapse bg-white">
              <thead className="sticky top-0">
                <tr>
                  <th className={HEADER_TH}>구분</th>
                  <th className={HEADER_TH}>접수번호</th>
                  <th className={HEADER_TH}>접수일자</th>
                  <th className={HEADER_TH}>거래처</th>
                  <th className={HEADER_TH}>접수자명</th>
                  <th className={HEADER_TH}>품번</th>
                  <th className={HEADER_TH}>품명</th>
                  <th className={HEADER_TH}>단위</th>
                  <th className={HEADER_TH}>수량</th>
                  <th className={HEADER_TH}>비용유형</th>
                  <th className={HEADER_TH}>Serial No</th>
                  <th className={HEADER_TH}>Lot No</th>
                  <th className={HEADER_TH}>접수부서</th>
                  <th className={HEADER_TH}>접수담당자</th>
                  <th className={HEADER_TH}>처리구분</th>
                  <th className={HEADER_TH}>내수/수출</th>
                  <th className={HEADER_TH}>비고</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: PartsUsageRow, i: number) => (
                  <tr
                    key={`${r.QryType}-${r.ReqSeq}-${r.ReqSerl}-${i}`}
                    style={{ background: i % 2 === 1 ? ZEBRA_BG : 'white' }}
                  >
                    <td className={`${CELL_TD} text-center`}>{qryTypeLabel(r.QryType)}</td>
                    <td className={CELL_TD}>{trimOr(r.RecvNo)}</td>
                    <td className={`${CELL_TD} text-center`} style={{ fontFamily: NUM_FONT }}>
                      {fmtYmd(r.RecvDate)}
                    </td>
                    <td className={CELL_TD}>{trimOr(r.CustName)}</td>
                    <td className={CELL_TD}>{trimOr(r.RecvName)}</td>
                    <td className={CELL_TD}>{r.ItemNo.trim()}</td>
                    <td className={CELL_TD}>{r.ItemName.trim()}</td>
                    <td className={`${CELL_TD} text-center`}>{r.UnitName.trim()}</td>
                    <td className={`${CELL_TD} text-right font-bold`} style={{ fontFamily: NUM_FONT }}>
                      {r.Qty}
                    </td>
                    <td className={CELL_TD}>{r.CostTypeName.trim()}</td>
                    <td className={CELL_TD}>{trimOr(r.SerialNo)}</td>
                    <td className={CELL_TD}>{trimOr(r.LotNo)}</td>
                    <td className={CELL_TD}>{trimOr(r.RecvDeptName)}</td>
                    <td className={CELL_TD}>{trimOr(r.RecvEmpName)}</td>
                    <td className={CELL_TD}>{r.ASProcName.trim()}</td>
                    <td className={CELL_TD}>{r.SMExpKindName.trim()}</td>
                    <td className={CELL_TD}>{trimOr(r.Remark, '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
