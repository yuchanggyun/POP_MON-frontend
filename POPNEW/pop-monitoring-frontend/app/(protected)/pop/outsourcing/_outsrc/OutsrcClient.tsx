'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { OutsrcPageProfile } from '@/lib/auth/outsrcProfiles';
import { OUTSRC_PAGES } from '@/lib/auth/outsrcProfiles';
import { outsrcApiFor } from './outsrcApi';
import { WORK_STATUS, WORK_STATUS_LABEL } from './types';
import { PROC_ACTION_LABEL, needsConfirm, procAction } from './procAction';
import type { VirtOrderRow, VirtProcRow } from './types';

/**
 * 외주 실적 입력 화면.
 *
 * 이 화면에 **없는 것**이 설계의 핵심이다:
 *   · 사업장 선택 — 서버가 고정한다
 *   · 작업구역 선택 — 서버가 정한다. 초기 운영에서는 **붐제관 7구역 전체**가 내려오고
 *                    (구역 배정이 아직 어렵다는 현업 판단), 자기 구역이 아닌 행에는 배지를 단다.
 *                    그 밖 구역은 열어도 차단된다.
 *   · 작업자 선택        — 서버가 업체 슬롯을 배정한다
 *   · 시간 입력·수정     — 서버 관측 시각이 유일한 위조 불가 축이다
 *   · 공수 표시          — 계산값이 신뢰 불가다(날짜를 참조하지 않아 여러 날 작업이 틀린다)
 *
 * 남는 것은 **시작·종료**뿐이며, 이미 끝난 공정은 **재시작**으로 구분해 부른다 —
 * 서버는 재작업을 허용하므로 막지 않지만, 화면이 미시작과 완료를 같은 말로 부르면
 * 현장이 끝난 공정을 새로 시작하는 것으로 오해한다(운영 canary 에서 드러난 문제).
 */

const S = {
  page: {
    minHeight: '100vh',
    background: '#eef1f5',
    padding: '20px 20px 40px',
    boxSizing: 'border-box' as const,
  },
  shell: { maxWidth: 900, margin: '0 auto' },
  card: {
    background: '#ffffff',
    border: '1px solid #d3d9e0',
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(16,24,40,0.06)',
  },
};

/**
 * 구역 번호 → 공정명. 초기 운영에서는 전 구역이 한 화면에 섞여 내려오므로
 * 행마다 어느 구역인지 보여야 한다 — 없으면 남의 구역 공정을 자기 것으로 오인한다.
 */
const ZONE_NAME: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

function statusTone(status: number | null): { bg: string; fg: string; label: string } {
  if (status === WORK_STATUS.RUNNING) return { bg: '#e8f3ff', fg: '#0b4d92', label: '작업중' };
  if (status === WORK_STATUS.DONE) return { bg: '#e9f7ee', fg: '#1a6b38', label: '완료' };
  if (status === WORK_STATUS.STOPPED) return { bg: '#fff4e0', fg: '#8a5300', label: '중단' };
  if (status === WORK_STATUS.AUTO_END) return { bg: '#f0f0f3', fg: '#4a5260', label: '자동종료' };
  if (status === WORK_STATUS.IDLE) return { bg: '#f0f0f3', fg: '#4a5260', label: '비가동' };
  return { bg: '#f4f6f8', fg: '#6b7480', label: '미시작' };
}

export default function OutsrcClient({ profile }: { profile: OutsrcPageProfile }) {
  // 사내 로그인 사용자는 외주 세션이 없으므로 화면 식별자를 서버에 함께 보낸다
  const outsrcApi = useMemo(() => outsrcApiFor(profile.slug), [profile.slug]);
  const [orders, setOrders] = useState<VirtOrderRow[]>([]);
  const [orderSeq, setOrderSeq] = useState<number | null>(null);
  const [procs, setProcs] = useState<VirtProcRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busySerl, setBusySerl] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => orders.find((o) => o.VirtOrderSeq === orderSeq) ?? null,
    [orders, orderSeq],
  );

  const loadOrders = useCallback(async () => {
    setError(null);
    try {
      const rows = await outsrcApi.virtOrders();
      setOrders(rows ?? []);
      setOrderSeq((prev) =>
        prev !== null && rows?.some((r) => r.VirtOrderSeq === prev)
          ? prev
          : (rows?.[0]?.VirtOrderSeq ?? null),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '작업지시를 불러오지 못했습니다.');
    }
  }, []);

  const loadProcs = useCallback(async (seq: number) => {
    setLoading(true);
    setError(null);
    try {
      setProcs((await outsrcApi.virtProcs(seq)) ?? []);
    } catch (e) {
      setProcs([]);
      setError(e instanceof Error ? e.message : '공정을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    if (orderSeq === null) {
      setProcs([]);
      return;
    }
    void loadProcs(orderSeq);
  }, [orderSeq, loadProcs]);

  async function act(row: VirtProcRow) {
    if (orderSeq === null) return;
    const kind = procAction(row.WorkStatus);
    if (
      needsConfirm(kind) &&
      !window.confirm(
        `${row.ProcName}\n\n이미 완료된 공정입니다. 다시 시작하시겠습니까?`,
      )
    ) {
      return;
    }
    setBusySerl(row.VirtProcSerl);
    setError(null);
    try {
      if (kind !== 'end') {
        await outsrcApi.start({
          virtOrderSeq: orderSeq,
          procTypeSeq: row.ProcTypeSeq,
          procSeq: row.ProcSeq,
        });
      } else {
        if (row.VirtWorkSeq === null) return;
        await outsrcApi.end({ virtOrderSeq: orderSeq, virtWorkSeq: row.VirtWorkSeq });
      }
      await loadProcs(orderSeq);
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했습니다.');
    } finally {
      setBusySerl(null);
    }
  }

  return (
    <main style={S.page}>
      <div style={S.shell}>
        {/* 업체·구역 표시 — 고정값이고 바꿀 수 없다 */}
        <header
          style={{
            ...S.card,
            padding: '16px 18px',
            marginBottom: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 13, color: '#7b8593', marginBottom: 2 }}>
              CP 붐제관 외주
            </div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: '#16202c' }}>
              {profile.vendorName}
              <span style={{ color: '#c3cad3', margin: '0 8px', fontWeight: 400 }}>·</span>
              {profile.procName}
            </h1>
          </div>
          <span
            style={{
              padding: '6px 10px',
              borderRadius: 4,
              background: '#f4f6f8',
              color: '#5a6472',
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: 'nowrap',
            }}
          >
            붐제관 전 구역 표시
          </span>
          <Link
            href={`/pop/outsourcing/${profile.slug}/status`}
            style={{
              padding: '11px 16px',
              borderRadius: 6,
              border: '1px solid #b9c2cc',
              background: '#ffffff',
              color: '#2c3742',
              fontSize: 15,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            진행현황 보기
          </Link>
        </header>

        {/* 작업지시 선택 */}
        <section style={{ ...S.card, padding: '14px 18px', marginBottom: 14 }}>
          <label
            htmlFor="outsrc-order"
            style={{ display: 'block', fontSize: 13, color: '#5a6472', marginBottom: 6 }}
          >
            작업지시
          </label>
          {orders.length === 0 ? (
            <p style={{ margin: 0, fontSize: 15, color: '#8a94a2' }}>
              진행 중인 작업지시가 없습니다. 사내 관리자가 지시를 발행하면 여기에 나타납니다.
            </p>
          ) : (
            <select
              id="outsrc-order"
              value={orderSeq ?? ''}
              onChange={(e) => setOrderSeq(Number(e.target.value))}
              style={{
                width: '100%',
                height: 48,
                fontSize: 17,
                padding: '0 12px',
                borderRadius: 6,
                border: '1px solid #b9c2cc',
                background: '#ffffff',
                color: '#1b2430',
              }}
            >
              {orders.map((o) => (
                <option key={o.VirtOrderSeq} value={o.VirtOrderSeq}>
                  {o.VirtOrderNo} · {o.ModelName}
                  {o.SerialNo ? ` · ${o.SerialNo}` : ''}
                </option>
              ))}
            </select>
          )}
          {selected?.Remark ? (
            <p style={{ margin: '10px 0 0', fontSize: 14, color: '#5a6472' }}>
              {selected.Remark}
            </p>
          ) : null}
        </section>

        {error ? (
          <div
            role="alert"
            style={{
              ...S.card,
              borderColor: '#e6b4b4',
              background: '#fdf3f3',
              color: '#8f2d2d',
              padding: '12px 16px',
              marginBottom: 14,
              fontSize: 15,
            }}
          >
            {error}
          </div>
        ) : null}

        {/* 공정 목록 — 자기 구역 행만 서버가 내려준다 */}
        <section style={{ ...S.card, overflow: 'hidden' }}>
          <div
            style={{
              padding: '12px 18px',
              borderBottom: '1px solid #e2e7ed',
              fontSize: 15,
              fontWeight: 700,
              color: '#2c3742',
            }}
          >
            공정 {loading ? '' : `(${procs.length})`}
          </div>

          {loading ? (
            <p style={{ padding: '28px 18px', margin: 0, color: '#8a94a2', fontSize: 15 }}>
              불러오는 중…
            </p>
          ) : procs.length === 0 ? (
            <p style={{ padding: '28px 18px', margin: 0, color: '#8a94a2', fontSize: 15 }}>
              이 지시에 표시할 공정이 없습니다.
            </p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {procs.map((row) => {
                const tone = statusTone(row.WorkStatus);
                const action = procAction(row.WorkStatus);
                const busy = busySerl === row.VirtProcSerl;
                return (
                  <li
                    key={row.VirtProcSerl}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '14px 18px',
                      borderTop: '1px solid #eef1f4',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 180 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontSize: 18, fontWeight: 700, color: '#1b2430' }}>
                          {row.ProcName}
                        </span>
                        {row.ProcLocSeq !== profile.procLocSeq ? (
                          <span
                            style={{
                              padding: '3px 8px',
                              borderRadius: 4,
                              background: '#fff4e0',
                              color: '#8a5300',
                              fontSize: 12,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {ZONE_NAME[row.ProcLocSeq] ?? `구역 ${row.ProcLocSeq}`}
                          </span>
                        ) : null}
                      </div>
                      {row.WorkingSTDate ? (
                        <div style={{ fontSize: 13, color: '#7b8593', marginTop: 3 }}>
                          시작 {row.WorkingSTDate} {row.WorkingSTTime ?? ''}
                          {row.WorkingENDDate
                            ? ` · 종료 ${row.WorkingENDDate} ${row.WorkingENDTime ?? ''}`
                            : ''}
                        </div>
                      ) : null}
                    </div>

                    <span
                      style={{
                        padding: '6px 12px',
                        borderRadius: 999,
                        background: tone.bg,
                        color: tone.fg,
                        fontSize: 14,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.WorkStatus === null
                        ? '미시작'
                        : (WORK_STATUS_LABEL[row.WorkStatus] ?? tone.label)}
                    </span>

                    <button
                      type="button"
                      disabled={busy || (action === 'end' && row.VirtWorkSeq === null)}
                      onClick={() => void act(row)}
                      style={{
                        minWidth: 108,
                        height: 48,
                        padding: '0 18px',
                        borderRadius: 6,
                        // 재시작은 이미 끝난 공정을 다시 여는 것이라 주 동작처럼 보이면 안 된다
                        border: action === 'restart' ? '1px solid #b9c2cc' : 'none',
                        cursor: busy ? 'default' : 'pointer',
                        background: busy
                          ? '#b9c2cc'
                          : action === 'end'
                            ? '#1a6b38'
                            : action === 'restart'
                              ? '#ffffff'
                              : '#1f5fa8',
                        color: busy
                          ? '#ffffff'
                          : action === 'restart'
                            ? '#4a5260'
                            : '#ffffff',
                        fontSize: 16,
                        fontWeight: 700,
                      }}
                    >
                      {busy ? '처리 중…' : PROC_ACTION_LABEL[action]}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
