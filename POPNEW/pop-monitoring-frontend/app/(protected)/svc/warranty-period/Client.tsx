// app/(protected)/svc/warranty-period/Client.tsx
// 판매보증기간관리_evdm (PgmSeq 2002688) — 조회 + 수정 UI (쓰기 게이트 OFF, Phase 2)
// 조회 SP evdm_SSIASAssureQuery. 수정/삭제는 evdm_SSIASAssureSave 대응 예정이나
// 백엔드가 화면별 게이트(SVC_WRITE_ENABLED_WARRANTY) 없이는 항상 403을 반환한다 — 제출해도 실제 반영되지 않는다.

'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteWarrantyRow,
  fetchWarrantyRows,
  saveWarrantyUpdate,
  type WarrantyQuery,
  type WarrantyRow,
  type WarrantyUpdateInput,
} from './_lib/api';
import { monthAgoIso, todayIso } from '../_lib/query-defaults';

const IN_OUT_TYPE_OPTIONS = [
  { value: 0, label: '전체' },
  { value: 2000115001, label: '거래명세서' },
  { value: 2000115002, label: '기타출고' },
  { value: 2000115003, label: '수출Invoice' },
  { value: 2000115004, label: '서비스접수' },
  { value: 2000115005, label: '서비스처리' },
  { value: 2000115006, label: '배달검수보고서확정' },
];

const LABEL_CLS = 'shrink-0 text-[11px] font-semibold uppercase tracking-wide text-zinc-500';
const INPUT_CLS =
  'h-[30px] rounded border border-zinc-300 bg-white px-2 text-[13px] text-zinc-900 outline-none focus:border-zinc-500';

const emptyQuery: WarrantyQuery = {};

/** 조건 미지정 조회는 SP가 전체 원장(.206 실측 620,535행)을 스캔한다 — 최소 1개 필드 요구 */
function hasFilter(q: WarrantyQuery): boolean {
  return Object.values(q).some((v) => v !== undefined && v !== '' && v !== 0);
}

export default function Client({ userSeq }: { userSeq: number }) {
  const [apiBase] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('apiBase')
      : null,
  );

  // 검색조건 (draft)
  const [umInOutType, setUmInOutType] = useState(0);
  const [inOutNo, setInOutNo] = useState('');
  // Phase 3 정책 — 기본 조회기간(입출고일) 최근 1개월(롤링) 통일
  const [inOutDateFr, setInOutDateFr] = useState(monthAgoIso());
  const [inOutDateTo, setInOutDateTo] = useState(todayIso());
  const [itemNo, setItemNo] = useState('');
  const [lotNo, setLotNo] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [assureDateFr, setAssureDateFr] = useState('');
  const [assureDateTo, setAssureDateTo] = useState('');

  const [applied, setApplied] = useState<WarrantyQuery>(emptyQuery);
  const [selected, setSelected] = useState<WarrantyRow | null>(null);

  const dataQ = useQuery({
    queryKey: ['svcWarrantyPeriod', applied, apiBase],
    queryFn: () => fetchWarrantyRows(applied, apiBase),
    enabled: hasFilter(applied),
    refetchOnWindowFocus: false,
  });

  const rows = dataQ.data?.rows ?? [];

  // 조건 없이 조회하면 SP가 전체 원장을 스캔한다(.206 실측: 무필터 620,535행) —
  // 최소 1개 조건을 강제해 과다조회를 사전 차단한다.
  const hasAnyFilter =
    umInOutType !== 0 ||
    inOutNo.trim() !== '' ||
    inOutDateFr !== '' ||
    inOutDateTo !== '' ||
    itemNo.trim() !== '' ||
    lotNo.trim() !== '' ||
    serialNo.trim() !== '' ||
    assureDateFr !== '' ||
    assureDateTo !== '';

  const onSearch = () => {
    if (!hasAnyFilter) return;
    const next: WarrantyQuery = {
      umInOutType: umInOutType || undefined,
      inOutNo: inOutNo.trim() || undefined,
      inOutDateFr: inOutDateFr.replaceAll('-', '') || undefined,
      inOutDateTo: inOutDateTo.replaceAll('-', '') || undefined,
      itemNo: itemNo.trim() || undefined,
      lotNo: lotNo.trim() || undefined,
      serialNo: serialNo.trim() || undefined,
      assureDateFr: assureDateFr.replaceAll('-', '') || undefined,
      assureDateTo: assureDateTo.replaceAll('-', '') || undefined,
    };
    setApplied(next);
  };

  return (
    <div className="flex h-screen flex-col bg-zinc-50 text-zinc-900">
      <div className="border-b border-zinc-200 bg-white px-4 py-3">
        <h1 className="text-lg font-bold">판매보증기간관리</h1>
        <p className="mt-0.5 text-[12px] text-zinc-500">
          거래명세서/기타출고/수출Invoice/서비스접수/서비스처리/배달검수보고서확정 원천의
          판매보증기간을 조회·관리합니다. (조회 SP evdm_SSIASAssureQuery)
        </p>
      </div>

      {/* 검색조건 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-200 bg-white px-4 py-3">
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>원천구분</span>
          <select
            className={`${INPUT_CLS} w-[150px]`}
            value={umInOutType}
            onChange={(e) => setUmInOutType(Number(e.target.value))}
          >
            {IN_OUT_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>원천번호</span>
          <input
            className={`${INPUT_CLS} w-[130px]`}
            value={inOutNo}
            placeholder="앞자리 일치"
            onChange={(e) => setInOutNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>원천일자</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={inOutDateFr}
            onChange={(e) => setInOutDateFr(e.target.value)}
          />
          <span className="text-zinc-400">~</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={inOutDateTo}
            onChange={(e) => setInOutDateTo(e.target.value)}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>품번</span>
          <input
            className={`${INPUT_CLS} w-[120px]`}
            value={itemNo}
            placeholder="앞자리 일치"
            onChange={(e) => setItemNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>LOT NO</span>
          <input
            className={`${INPUT_CLS} w-[110px]`}
            value={lotNo}
            onChange={(e) => setLotNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>SERIAL NO</span>
          <input
            className={`${INPUT_CLS} w-[110px]`}
            value={serialNo}
            onChange={(e) => setSerialNo(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className={LABEL_CLS}>보증기간</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={assureDateFr}
            onChange={(e) => setAssureDateFr(e.target.value)}
          />
          <span className="text-zinc-400">~</span>
          <input
            type="date"
            className={`${INPUT_CLS} w-[140px]`}
            value={assureDateTo}
            onChange={(e) => setAssureDateTo(e.target.value)}
          />
        </label>
        <button
          type="button"
          disabled={!hasAnyFilter}
          title={hasAnyFilter ? undefined : '조회조건을 1개 이상 입력해야 합니다(전체조회는 대량행 위험)'}
          className="h-[30px] rounded bg-zinc-900 px-5 text-[13px] font-semibold text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300"
          onClick={onSearch}
        >
          조회
        </button>
        {!hasAnyFilter && (
          <span className="text-[11.5px] text-amber-700">
            조건 없이 조회하면 전체 원장(수십만 행)을 스캔합니다 — 조건을 1개 이상 입력하세요
          </span>
        )}
        <span className="ml-auto text-[12px] text-zinc-500">
          {dataQ.isFetching
            ? '조회중…'
            : dataQ.isError
              ? '조회 오류'
              : dataQ.data
                ? `${dataQ.data.total}건`
                : '조건 입력 후 조회하세요'}
        </span>
      </div>

      {/* 그리드 + 상세/수정 패널 */}
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto p-3">
          <table className="w-full border-collapse bg-white text-[12.5px]">
            <thead className="sticky top-0 z-10 bg-zinc-100">
              <tr>
                {[
                  '원천일자', '원천번호', '원천구분', '품번', '품명', 'LOT NO', 'SERIAL NO',
                  '보증시작일', '보증종료일', '거래처', 'Buyer거래처', 'Buyer판매일', '비고',
                ].map((h) => (
                  <th key={h} className="border border-zinc-200 px-2 py-1.5 text-left font-semibold text-zinc-600">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.AssureSeq}
                  className={`cursor-pointer hover:bg-zinc-50 ${selected?.AssureSeq === r.AssureSeq ? 'bg-blue-50' : ''}`}
                  onClick={() => setSelected(r)}
                >
                  <td className="border border-zinc-200 px-2 py-1">{r.InOutDate ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.InOutNo ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.UMInOutTypeName ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.ItemNo ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.ItemName ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.LotNo ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.SerialNo ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.AssureDateFr ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.AssureDateTo ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.CustName ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.BuyerCustName ?? ''}</td>
                  <td className="border border-zinc-200 px-2 py-1">{r.BuyerSellDate ?? ''}</td>
                  <td className="max-w-[200px] truncate border border-zinc-200 px-2 py-1" title={r.Remark ?? ''}>
                    {r.Remark ?? ''}
                  </td>
                </tr>
              ))}
              {!dataQ.isFetching && rows.length === 0 && (
                <tr>
                  <td colSpan={13} className="border border-zinc-200 px-3 py-8 text-center text-zinc-500">
                    {dataQ.isError
                      ? '조회 오류 — 재시도해 주세요'
                      : dataQ.data
                        ? '조회 결과 없음'
                        : '조회조건을 입력하고 조회 버튼을 눌러 주세요'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <EditPanel
            key={selected.AssureSeq}
            row={selected}
            apiBase={apiBase}
            userSeq={userSeq}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </div>
  );
}

function EditPanel({
  row,
  apiBase,
  userSeq,
  onClose,
}: {
  row: WarrantyRow;
  apiBase: string | null;
  userSeq: number;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<WarrantyUpdateInput>(() => ({
    assureDateFr: row.AssureDateFr ?? '',
    assureDateTo: row.AssureDateTo ?? '',
    remark: row.Remark ?? '',
    buyerSellDate: row.BuyerSellDate ?? '',
    buyerCustSeq: row.BuyerCustSeq != null ? String(row.BuyerCustSeq) : '',
  }));
  const [notice, setNotice] = useState<string | null>(null);

  const updateM = useMutation({
    mutationFn: () => saveWarrantyUpdate(row.AssureSeq, form, userSeq, apiBase),
    onSuccess: () => {
      setNotice('저장되었습니다');
      void qc.invalidateQueries({ queryKey: ['svcWarrantyPeriod'] });
    },
    onError: (e: Error) => setNotice(e.message),
  });
  const deleteM = useMutation({
    mutationFn: () => deleteWarrantyRow(row.AssureSeq, userSeq, apiBase),
    onSuccess: () => {
      setNotice('삭제되었습니다');
      void qc.invalidateQueries({ queryKey: ['svcWarrantyPeriod'] });
    },
    onError: (e: Error) => setNotice(e.message),
  });

  const dirty = useMemo(
    () =>
      form.assureDateFr !== (row.AssureDateFr ?? '') ||
      form.assureDateTo !== (row.AssureDateTo ?? '') ||
      form.remark !== (row.Remark ?? '') ||
      form.buyerSellDate !== (row.BuyerSellDate ?? '') ||
      form.buyerCustSeq !== (row.BuyerCustSeq != null ? String(row.BuyerCustSeq) : ''),
    [form, row],
  );

  return (
    <div className="flex w-[340px] shrink-0 flex-col border-l border-zinc-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[13px] font-bold">보증기간 상세/수정</h2>
        <button type="button" className="text-zinc-400 hover:text-zinc-700" onClick={onClose}>
          닫기
        </button>
      </div>

      <div className="mb-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-[11.5px] text-amber-800">
        이 화면은 현재 조회 전용입니다(쓰기 게이트 OFF). 저장/삭제를 눌러도 서버가 거부합니다.
        SP 조사 결과 신규 행 생성(추가)은 evdm_SSIASAssureSave에서 비활성화되어 있습니다.
      </div>

      <dl className="mb-3 space-y-1 text-[12px] text-zinc-600">
        <Row label="AssureSeq" value={String(row.AssureSeq)} />
        <Row label="품번/품명" value={`${row.ItemNo ?? ''} / ${row.ItemName ?? ''}`} />
        <Row label="원천" value={`${row.UMInOutTypeName ?? ''} ${row.InOutNo ?? ''}`} />
        <Row label="거래처" value={row.CustName ?? ''} />
      </dl>

      <label className="mb-2 block">
        <span className={LABEL_CLS}>보증시작일 (YYYYMMDD)</span>
        <input
          className={`${INPUT_CLS} mt-1 w-full`}
          value={form.assureDateFr ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, assureDateFr: e.target.value }))}
        />
      </label>
      <label className="mb-2 block">
        <span className={LABEL_CLS}>보증종료일 (YYYYMMDD)</span>
        <input
          className={`${INPUT_CLS} mt-1 w-full`}
          value={form.assureDateTo ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, assureDateTo: e.target.value }))}
        />
      </label>
      <label className="mb-2 block">
        <span className={LABEL_CLS}>Buyer 판매일 (YYYYMMDD)</span>
        <input
          className={`${INPUT_CLS} mt-1 w-full`}
          value={form.buyerSellDate ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, buyerSellDate: e.target.value }))}
        />
      </label>
      <label className="mb-2 block">
        <span className={LABEL_CLS}>Buyer 거래처(CustSeq)</span>
        <input
          className={`${INPUT_CLS} mt-1 w-full`}
          value={form.buyerCustSeq ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, buyerCustSeq: e.target.value }))}
        />
      </label>
      <label className="mb-3 block">
        <span className={LABEL_CLS}>비고</span>
        <textarea
          className={`${INPUT_CLS} mt-1 h-[80px] w-full py-1`}
          value={form.remark ?? ''}
          onChange={(e) => setForm((f) => ({ ...f, remark: e.target.value }))}
        />
      </label>

      {notice && (
        <div className="mb-2 rounded border border-zinc-200 bg-zinc-50 px-2 py-1.5 text-[11.5px] text-zinc-700">
          {notice}
        </div>
      )}

      <div className="mt-auto flex gap-2 pt-2">
        <button
          type="button"
          disabled={!dirty || updateM.isPending}
          className="h-[32px] flex-1 rounded bg-zinc-900 text-[12.5px] font-semibold text-white disabled:opacity-40"
          onClick={() => updateM.mutate()}
        >
          {updateM.isPending ? '저장 중…' : '저장'}
        </button>
        <button
          type="button"
          disabled={deleteM.isPending}
          className="h-[32px] rounded border border-red-300 px-3 text-[12.5px] font-semibold text-red-700 disabled:opacity-40"
          onClick={() => {
            if (window.confirm('이 보증기간 행을 삭제하시겠습니까?')) deleteM.mutate();
          }}
        >
          삭제
        </button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-zinc-400">{label}</span>
      <span className="truncate text-right text-zinc-800" title={value}>
        {value}
      </span>
    </div>
  );
}
