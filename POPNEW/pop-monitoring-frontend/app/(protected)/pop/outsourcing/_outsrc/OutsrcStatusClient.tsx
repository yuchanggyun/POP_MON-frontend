'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { OutsrcPageProfile } from '@/lib/auth/outsrcProfiles';
import { OUTSRC_PAGES } from '@/lib/auth/outsrcProfiles';
import { outsrcApiFor } from './outsrcApi';
import { WORK_STATUS } from './types';
import type { StatusRow } from './types';

/**
 * 붐제관 전체 공정진행현황 — 읽기 전용.
 *
 * 「자기 구역 1개」 원칙의 명시적 예외다. 업체는 7구역 전체의 **진행 상태**를 보되
 * 자기 구역 밖에는 쓰지 못한다. 구역 목록은 서버 상수이며 요청이 주장할 수 없다.
 *
 * 표준 경로로는 이 데이터를 볼 수 없다 — 가상지시 실적은 매핑 전까지 실테이블에 없다.
 */

/** 구역 열 순서 — 공정 흐름 순(제관 → 쇼트하도) */
const ZONE_COLUMNS = [97, 98, 99, 100, 101, 102, 103];

const ZONE_LABEL: Record<number, string> = Object.fromEntries(
  OUTSRC_PAGES.map((p) => [p.procLocSeq, p.procName]),
);

type Cell = { done: number; running: number; total: number };

function cellTone(c: Cell | undefined): { bg: string; fg: string; text: string } {
  if (!c || c.total === 0) return { bg: '#f4f6f8', fg: '#a5adb8', text: '—' };
  if (c.done === c.total) return { bg: '#e9f7ee', fg: '#1a6b38', text: '완료' };
  if (c.running > 0) return { bg: '#e8f3ff', fg: '#0b4d92', text: `진행 ${c.done}/${c.total}` };
  if (c.done > 0) return { bg: '#fff8e6', fg: '#7a5600', text: `${c.done}/${c.total}` };
  return { bg: '#ffffff', fg: '#6b7480', text: `0/${c.total}` };
}

export default function OutsrcStatusClient({
  profile,
}: {
  profile: OutsrcPageProfile;
}) {
  const outsrcApi = useMemo(() => outsrcApiFor(profile.slug), [profile.slug]);
  const [rows, setRows] = useState<StatusRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await outsrcApi.statusProcs();
        if (!cancelled) setRows(data ?? []);
      } catch (e) {
        if (!cancelled) {
          setRows([]);
          setError(e instanceof Error ? e.message : '현황을 불러오지 못했습니다.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /** 지시(호기) × 구역 크로스탭 */
  const table = useMemo(() => {
    const orders = new Map<
      number,
      { no: string; model: string; serial: string | null; cells: Map<number, Cell> }
    >();
    for (const r of rows) {
      const entry =
        orders.get(r.VirtOrderSeq) ??
        {
          no: r.VirtOrderNo,
          model: r.ModelName,
          serial: r.SerialNo,
          cells: new Map<number, Cell>(),
        };
      const cell = entry.cells.get(r.ProcLocSeq) ?? { done: 0, running: 0, total: 0 };
      cell.total += 1;
      if (r.WorkStatus === WORK_STATUS.DONE) cell.done += 1;
      else if (r.WorkStatus === WORK_STATUS.RUNNING) cell.running += 1;
      entry.cells.set(r.ProcLocSeq, cell);
      orders.set(r.VirtOrderSeq, entry);
    }
    return [...orders.entries()].map(([seq, v]) => ({ seq, ...v }));
  }, [rows]);

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#eef1f5',
        padding: '20px 20px 40px',
        boxSizing: 'border-box',
      }}
    >
      <div style={{ maxWidth: 1120, margin: '0 auto' }}>
        <header
          style={{
            background: '#ffffff',
            border: '1px solid #d3d9e0',
            borderRadius: 10,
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
              CP 붐제관 전체 공정진행현황
            </div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#16202c' }}>
              {profile.vendorName}
              <span style={{ color: '#c3cad3', margin: '0 8px', fontWeight: 400 }}>·</span>
              {profile.procName}
            </h1>
          </div>
          <Link
            href={`/pop/outsourcing/${profile.slug}`}
            style={{
              padding: '11px 16px',
              borderRadius: 6,
              background: '#1f5fa8',
              color: '#ffffff',
              fontSize: 15,
              fontWeight: 700,
              textDecoration: 'none',
            }}
          >
            실적 입력으로
          </Link>
        </header>

        {error ? (
          <div
            role="alert"
            style={{
              border: '1px solid #e6b4b4',
              background: '#fdf3f3',
              color: '#8f2d2d',
              borderRadius: 10,
              padding: '12px 16px',
              marginBottom: 14,
              fontSize: 15,
            }}
          >
            {error}
          </div>
        ) : null}

        <div
          style={{
            background: '#ffffff',
            border: '1px solid #d3d9e0',
            borderRadius: 10,
            overflow: 'hidden',
          }}
        >
          {loading ? (
            <p style={{ padding: '28px 18px', margin: 0, color: '#8a94a2', fontSize: 15 }}>
              불러오는 중…
            </p>
          ) : table.length === 0 ? (
            <p style={{ padding: '28px 18px', margin: 0, color: '#8a94a2', fontSize: 15 }}>
              진행 중인 작업지시가 없습니다.
            </p>
          ) : (
            // 열이 9개라 좁은 화면에서 가로 스크롤이 필요하다 — 페이지 자체는 넘치지 않는다
            <div style={{ overflowX: 'auto' }}>
              <table
                style={{
                  width: '100%',
                  minWidth: 860,
                  borderCollapse: 'collapse',
                  fontSize: 14,
                }}
              >
                <thead>
                  <tr style={{ background: '#f6f8fa' }}>
                    <th
                      style={{
                        textAlign: 'left',
                        padding: '11px 14px',
                        borderBottom: '1px solid #dfe4ea',
                        fontWeight: 700,
                        color: '#3a4553',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      작업지시 · 기종
                    </th>
                    {ZONE_COLUMNS.map((z) => (
                      <th
                        key={z}
                        style={{
                          padding: '11px 8px',
                          borderBottom: '1px solid #dfe4ea',
                          borderLeft: '1px solid #eef1f4',
                          fontWeight: 700,
                          color: z === profile.procLocSeq ? '#0b4d92' : '#3a4553',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {ZONE_LABEL[z] ?? z}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.map((o) => (
                    <tr key={o.seq}>
                      <td
                        style={{
                          padding: '11px 14px',
                          borderBottom: '1px solid #eef1f4',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <div style={{ fontWeight: 700, color: '#1b2430' }}>{o.no}</div>
                        <div style={{ fontSize: 12, color: '#7b8593', marginTop: 2 }}>
                          {o.model}
                          {o.serial ? ` · ${o.serial}` : ''}
                        </div>
                      </td>
                      {ZONE_COLUMNS.map((z) => {
                        const tone = cellTone(o.cells.get(z));
                        return (
                          <td
                            key={z}
                            style={{
                              padding: '9px 8px',
                              textAlign: 'center',
                              borderBottom: '1px solid #eef1f4',
                              borderLeft: '1px solid #eef1f4',
                              background: tone.bg,
                              color: tone.fg,
                              fontWeight: 700,
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {tone.text}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <p style={{ margin: '12px 2px 0', fontSize: 13, color: '#7b8593', lineHeight: 1.6 }}>
          진행 상태만 표시합니다. 자기 구역이 아닌 곳의 실적은 수정할 수 없습니다.
        </p>
      </div>
    </main>
  );
}
