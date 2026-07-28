'use client';
// app/(protected)/svc/repair-result/Client.tsx
// 서비스정비처리결과 (원화면 FrmSIASCustRepairResult_evdm, PgmSeq 2003316)
// 조회: evdm_SSIASCustWorkOrderResultQuery EXEC 직결 (RecvSeq 단일 필터).
// 처리결과 입력: 화면별 쓰기 게이트(SVC_WRITE_ENABLED_REPAIR_RESULT, 백엔드 Task E1)가 OFF인
//   동안은 제출 시 항상 403. 이 화면은 신규 등록(workingTag='A')만 지원한다(백엔드가 그 외는
//   400으로 거부 — D1 리뷰: 품목 U분기 SP 결함).

import { useCallback, useState } from 'react';
import {
  fetchRepairResult,
  submitRepairResult,
  computeItemAmounts,
  type RepairResultRow,
  type RepairResultItemInput,
} from './_lib/api';

function money(n: number): string {
  return n.toLocaleString();
}

const td: React.CSSProperties = {
  padding: '5px 8px',
  borderBottom: '1px solid #eee',
  whiteSpace: 'nowrap',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '4px 6px',
  fontSize: 12,
  border: '1px solid #ccc',
  borderRadius: 3,
};

const fieldLabelStyle: React.CSSProperties = {
  fontSize: 11,
  color: '#666',
  display: 'block',
  marginBottom: 2,
};

type DraftEntry = {
  workOrderDate: string;
  empSeq: string;
  itemSeq: string;
  laborCost: string;
  isFinish: string;
  finishDate: string;
  custSeq: string;
  chargeType: string;
  workOrder: string;
  remark: string;
  workFrDate: string;
  workToDate: string;
  workProgress: string;
  workResult: string;
  workDueDate: string;
};

const emptyDraft: DraftEntry = {
  workOrderDate: '',
  empSeq: '',
  itemSeq: '',
  laborCost: '',
  isFinish: '0',
  finishDate: '',
  custSeq: '',
  chargeType: '',
  workOrder: '',
  remark: '',
  workFrDate: '',
  workToDate: '',
  workProgress: '',
  workResult: '',
  workDueDate: '',
};

// 품목 입력 행 — 문자열 입력용 draft. 금액 3필드는 computeItemAmounts로 표시 시점에 계산한다
// (원시값 저장 없음). workingTag는 전 행 'A' 고정(헤더 'A' 한정과 일관 — D1 리뷰 결함 회피).
type ItemDraft = {
  key: number;
  itemSeq: string;
  qty: string;
  price: string;
  umOutType: string;
  whSeq: string;
};

let itemDraftKeySeq = 0;
function newItemDraft(): ItemDraft {
  itemDraftKeySeq += 1;
  return { key: itemDraftKeySeq, itemSeq: '', qty: '', price: '', umOutType: '', whSeq: '' };
}

export default function Client({ userSeq }: { userSeq: number }) {
  const [recvSeqInput, setRecvSeqInput] = useState('');
  const [rows, setRows] = useState<RepairResultRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [appliedRecvSeq, setAppliedRecvSeq] = useState<number | null>(null);

  const [draft, setDraft] = useState<DraftEntry>(emptyDraft);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveOk, setSaveOk] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [items, setItems] = useState<ItemDraft[]>([]);

  const addItem = useCallback(() => {
    setItems((prev) => [...prev, newItemDraft()]);
  }, []);

  const removeItem = useCallback((key: number) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const setItemField = useCallback(
    (key: number, field: keyof Omit<ItemDraft, 'key'>) =>
      (e: React.ChangeEvent<HTMLInputElement>) => {
        const { value } = e.target;
        setItems((prev) => prev.map((it) => (it.key === key ? { ...it, [field]: value } : it)));
      },
    [],
  );

  const load = useCallback(async () => {
    const recvSeq = Number(recvSeqInput);
    if (!recvSeqInput.trim() || !Number.isInteger(recvSeq) || recvSeq < 1) {
      setError('접수번호(RecvSeq)를 1 이상의 정수로 입력하세요.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await fetchRepairResult(recvSeq);
      setRows(result.rows);
      setAppliedRecvSeq(recvSeq);
    } catch (e) {
      setError(e instanceof Error ? e.message : '조회 실패');
      setRows([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  }, [recvSeqInput]);

  const onSave = useCallback(async () => {
    if (appliedRecvSeq == null) {
      setSaveError('먼저 접수번호로 조회한 뒤 처리결과를 입력하세요.');
      return;
    }
    if (!draft.workOrderDate || !draft.finishDate || !draft.chargeType) {
      setSaveError('필수 입력 누락: 작업지시일 / 완료일 / 처리구분');
      return;
    }
    setSaving(true);
    setSaveError(null);
    setSaveOk(null);
    try {
      // 품목 0건이면 items 자체를 생략 — 기존 헤더만 경로 보존(백엔드 optional 정합).
      const itemInputs: RepairResultItemInput[] | undefined = items.length
        ? items.map((it): RepairResultItemInput => {
            const qty = Number(it.qty) || 0;
            const price = Number(it.price) || 0;
            const { curAmt, curVat, totalAmt } = computeItemAmounts(qty, price);
            const whSeq = it.whSeq.trim() ? Number(it.whSeq) : undefined;
            return {
              workingTag: 'A',
              itemSeq: Number(it.itemSeq) || 0,
              qty,
              price,
              curAmt,
              curVat,
              totalAmt,
              umOutType: Number(it.umOutType) || 0,
              ...(whSeq !== undefined ? { whSeq } : {}),
            };
          })
        : undefined;

      const result = await submitRepairResult(
        {
          header: {
            workingTag: 'A',
            recvSeq: appliedRecvSeq,
            workOrderDate: draft.workOrderDate.replace(/-/g, ''),
            empSeq: Number(draft.empSeq) || 0,
            itemSeq: Number(draft.itemSeq) || 0,
            laborCost: Number(draft.laborCost) || 0,
            isFinish: draft.isFinish,
            finishDate: draft.finishDate.replace(/-/g, ''),
            chargeType: Number(draft.chargeType) || 0,
            custSeq: Number(draft.custSeq) || 0,
            workOrder: draft.workOrder || undefined,
            remark: draft.remark || undefined,
            workFrDate: draft.workFrDate.replace(/-/g, '') || undefined,
            workToDate: draft.workToDate.replace(/-/g, '') || undefined,
            workProgress: draft.workProgress || undefined,
            workResult: draft.workResult || undefined,
            workDueDate: draft.workDueDate.replace(/-/g, '') || undefined,
          },
          ...(itemInputs ? { items: itemInputs } : {}),
        },
        userSeq,
      );
      setSaveOk(`저장되었습니다 (WorkProgressSeq=${result.workProgressSeq})`);
      setDraft(emptyDraft);
      setItems([]);
      void load();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : '저장 실패');
    } finally {
      setSaving(false);
    }
  }, [appliedRecvSeq, draft, items, load, userSeq]);

  const setDraftField = (key: keyof DraftEntry) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setDraft((d) => ({ ...d, [key]: e.target.value }));
  };

  return (
    <div style={{ padding: 16, fontFamily: 'Bahnschrift, system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 18, fontWeight: 700, marginBottom: 4 }}>서비스정비처리결과</h1>
      <p style={{ fontSize: 12, color: '#888', marginBottom: 12 }}>
        AS 정비지시 처리결과 조회 및 입력 (접수번호 기준)
      </p>

      {/* 검색조건 */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <label style={{ fontSize: 12, color: '#555' }}>
          접수번호(RecvSeq)
          <input
            type="number"
            value={recvSeqInput}
            onChange={(e) => setRecvSeqInput(e.target.value)}
            placeholder="필수 입력"
            style={{ width: 120, marginLeft: 4 }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void load();
            }}
          />
        </label>
        <button onClick={() => void load()} disabled={loading}>
          {loading ? '조회중…' : '조회'}
        </button>
      </div>

      {error && <div style={{ color: '#c00', marginBottom: 8 }}>⚠ {error}</div>}

      {/* 결과 그리드 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 20 }}>
        <thead>
          <tr style={{ background: '#f3f3f7', textAlign: 'left' }}>
            {[
              '접수번호',
              '고객명',
              '품번',
              '품명',
              '작업지시일',
              '작업기간',
              '완료일',
              '완료여부',
              '담당자',
              '확정',
              '진행현황',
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
              <td style={td}>
                {r.workFrDate}
                {r.workToDate ? ` ~ ${r.workToDate}` : ''}
              </td>
              <td style={td}>{r.finishDate}</td>
              <td style={td}>{r.isFinish === '1' ? '완료' : '미완료'}</td>
              <td style={td}>{r.empName}</td>
              <td style={{ ...td, color: r.confirm === '1' ? '#177245' : undefined }}>
                {r.confirm === '1' ? '확정' : ''}
              </td>
              <td style={td}>{r.workProgress}</td>
              <td style={td}>{r.workResult}</td>
              <td style={{ ...td, textAlign: 'right' }}>{money(r.laborCost)}</td>
              <td style={{ ...td, textAlign: 'right' }}>{money(r.partAmt)}</td>
              <td style={td}>{r.remark}</td>
            </tr>
          ))}
          {!rows.length && !loading && (
            <tr>
              <td colSpan={15} style={{ ...td, textAlign: 'center', color: '#888' }}>
                {searched ? '데이터 없음' : '접수번호를 입력하고 조회 버튼을 누르세요'}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* 처리결과 입력 — 신규 등록(workingTag='A') 고정. 화면별 쓰기 게이트가 OFF인 동안은
          제출 시 서버가 항상 403으로 거부한다. */}
      <div style={{ border: '1px solid #e2e2ea', borderRadius: 6, padding: 14, maxWidth: 720 }}>
        <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>처리결과 입력 (신규 등록)</h2>
        <p style={{ fontSize: 11, color: '#a15c00', marginBottom: 10 }}>
          ⚠ 서버 쓰기 게이트(SVC_WRITE_ENABLED_REPAIR_RESULT)가 꺼져 있는 동안은 저장을 시도하면
          항상 403으로 거부됩니다. 이 화면은 신규 등록만 지원합니다(수정/삭제 미지원).
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <label>
            <span style={fieldLabelStyle}>작업지시일 *</span>
            <input type="date" style={inputStyle} value={draft.workOrderDate} onChange={setDraftField('workOrderDate')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>담당자(EmpSeq)</span>
            <input type="number" style={inputStyle} value={draft.empSeq} onChange={setDraftField('empSeq')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>품목(ItemSeq)</span>
            <input type="number" style={inputStyle} value={draft.itemSeq} onChange={setDraftField('itemSeq')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>공임(LaborCost)</span>
            <input type="number" style={inputStyle} value={draft.laborCost} onChange={setDraftField('laborCost')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>완료여부</span>
            <select style={inputStyle} value={draft.isFinish} onChange={setDraftField('isFinish')}>
              <option value="0">미완료</option>
              <option value="1">완료</option>
            </select>
          </label>
          <label>
            <span style={fieldLabelStyle}>완료일 *</span>
            <input type="date" style={inputStyle} value={draft.finishDate} onChange={setDraftField('finishDate')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>고객(CustSeq)</span>
            <input type="number" style={inputStyle} value={draft.custSeq} onChange={setDraftField('custSeq')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>처리구분(ChargeType) *</span>
            <input type="number" style={inputStyle} value={draft.chargeType} onChange={setDraftField('chargeType')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>작업기간(시작)</span>
            <input type="date" style={inputStyle} value={draft.workFrDate} onChange={setDraftField('workFrDate')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>작업기간(종료)</span>
            <input type="date" style={inputStyle} value={draft.workToDate} onChange={setDraftField('workToDate')} />
          </label>
          <label style={{ gridColumn: 'span 3' }}>
            <span style={fieldLabelStyle}>정비내역(WorkOrder)</span>
            <input type="text" style={inputStyle} value={draft.workOrder} onChange={setDraftField('workOrder')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>진행현황</span>
            <input type="text" style={inputStyle} value={draft.workProgress} onChange={setDraftField('workProgress')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>처리결과</span>
            <input type="text" style={inputStyle} value={draft.workResult} onChange={setDraftField('workResult')} />
          </label>
          <label>
            <span style={fieldLabelStyle}>완료예정일</span>
            <input type="date" style={inputStyle} value={draft.workDueDate} onChange={setDraftField('workDueDate')} />
          </label>
          <label style={{ gridColumn: 'span 3' }}>
            <span style={fieldLabelStyle}>비고</span>
            <input type="text" style={inputStyle} value={draft.remark} onChange={setDraftField('remark')} />
          </label>
        </div>

        {/* 품목 입력 그리드 — 선택(0건이면 기존 헤더만 경로 보존). 금액 3열은 자동계산 읽기전용. */}
        <div style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700 }}>품목</h3>
            <button type="button" onClick={addItem}>
              품목 추가
            </button>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: '#f3f3f7', textAlign: 'left' }}>
                {['품목(ItemSeq)', '수량', '단가', '출고유형', '창고(WhSeq)', '공급가', '부가세', '합계', ''].map(
                  (h) => (
                    <th key={h} style={{ padding: '4px 6px', borderBottom: '1px solid #ddd' }}>
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {items.map((it) => {
                const { curAmt, curVat, totalAmt } = computeItemAmounts(
                  Number(it.qty) || 0,
                  Number(it.price) || 0,
                );
                return (
                  <tr key={it.key}>
                    <td style={td}>
                      <input
                        type="number"
                        style={inputStyle}
                        value={it.itemSeq}
                        onChange={setItemField(it.key, 'itemSeq')}
                      />
                    </td>
                    <td style={td}>
                      <input type="number" style={inputStyle} value={it.qty} onChange={setItemField(it.key, 'qty')} />
                    </td>
                    <td style={td}>
                      <input
                        type="number"
                        style={inputStyle}
                        value={it.price}
                        onChange={setItemField(it.key, 'price')}
                      />
                    </td>
                    <td style={td}>
                      <input
                        type="number"
                        style={inputStyle}
                        value={it.umOutType}
                        onChange={setItemField(it.key, 'umOutType')}
                      />
                    </td>
                    <td style={td}>
                      <input
                        type="number"
                        style={inputStyle}
                        value={it.whSeq}
                        onChange={setItemField(it.key, 'whSeq')}
                      />
                    </td>
                    <td style={{ ...td, textAlign: 'right' }}>{money(curAmt)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{money(curVat)}</td>
                    <td style={{ ...td, textAlign: 'right' }}>{money(totalAmt)}</td>
                    <td style={td}>
                      <button type="button" onClick={() => removeItem(it.key)}>
                        삭제
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!items.length && (
                <tr>
                  <td colSpan={9} style={{ ...td, textAlign: 'center', color: '#888' }}>
                    입력된 품목 없음 (선택 — 미입력 시 헤더만 저장)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {saveError && <div style={{ color: '#c00', marginTop: 10, fontSize: 12 }}>⚠ {saveError}</div>}
        {saveOk && <div style={{ color: '#177245', marginTop: 10, fontSize: 12 }}>{saveOk}</div>}
        <button style={{ marginTop: 10 }} onClick={() => void onSave()} disabled={saving}>
          {saving ? '저장 시도중…' : '저장'}
        </button>
      </div>
    </div>
  );
}
