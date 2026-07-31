// frontend/pages/mat-out/index.js
// 자재관리 > 자재출고 — 조회 6화면 웹 전환 (READ-ONLY)
//   탭1 요청현황       = 원본 5369 자재출고요청조회
//   탭2 요청품목(생산) = 원본 1037 자재출고요청품목조회(생산)
//   탭3 출고(자재별)   = 원본 1039 자재출고조회(자재별)
//   탭4 출고(품목별)   = 원본 4013 자재출고조회(품목별)          [2026-07-29]
//   탭5 요청품목(외주) = 원본 1036 자재출고요청품목조회(외주)    [2026-07-29]
//   탭6 작업지시별자재 = 원본 4544 작업지시별자재조회            [2026-07-29]
// 표시 로직(탭 정의·포맷·쿼리 조립)은 lib/matOutView.mjs 로 분리해 단위 테스트 대상으로 둔다.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { TABS, findTab, fmtYmd, fmtNum, fmtBool, defaultRange, buildQueryString } from '../../lib/matOutView.mjs';
import styles from './MatOut.module.css';

export default function MatOutPage() {
  const router = useRouter();
  const [tabId, setTabId] = useState(TABS[0].id);
  const [range, setRange] = useState(() => defaultRange());
  const [texts, setTexts] = useState({});
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const tab = useMemo(() => findTab(tabId), [tabId]);

  // URL(?tab=)로 진입/북마크 지원 — 원본의 화면 단위 링크 감각을 유지한다.
  useEffect(() => {
    if (!router.isReady) return;
    const q = String(router.query.tab ?? '');
    if (q && TABS.some((t) => t.id === q)) setTabId(q);
  }, [router.isReady, router.query.tab]);

  const search = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/mat-out/${tab.id}?${buildQueryString(tab, range, texts)}`);
      const json = await res.json();
      if (!json.ok) throw new Error(json.error || '조회 실패');
      setData(json.data);
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, range, texts]);

  const switchTab = (id) => {
    setTabId(id);
    setTexts({});
    setData(null);
    setError('');
    router.replace({ pathname: '/mat-out', query: { tab: id } }, undefined, { shallow: true });
  };

  // internal 컬럼은 응답에는 있으나 표에는 감춘다(상세 이동 키 등).
  const cols = (data?.columns ?? []).filter((c) => !c.internal);
  const rows = data?.rows ?? [];
  const totals = data?.totals ?? {};

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>자재출고 조회</h1>
      <p className={styles.sub}>
        K-System 제뉴인 「자재관리 &gt; 자재출고」 조회 6화면의 웹 전환본입니다.
        원본 화면과 동일한 조회 SP·봉투를 그대로 호출하므로 결과가 일치합니다. 조회 전용(쓰기 없음).
      </p>

      <div className={styles.tabs}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`${styles.tab} ${t.id === tabId ? styles.tabOn : ''}`}
            onClick={() => switchTab(t.id)}
          >
            {t.title}
          </button>
        ))}
      </div>

      <div className={styles.cond}>
        <div className={styles.field}>
          <label>{tab.dateLabel}</label>
          <div className={styles.dateRange}>
            <input
              type="date"
              value={range.from}
              onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
            />
            <span>~</span>
            <input
              type="date"
              value={range.to}
              onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
            />
          </div>
        </div>
        {tab.texts.map((t) => (
          <div className={styles.field} key={t.key}>
            <label>{t.label}</label>
            <input
              type="text"
              value={texts[t.key] ?? ''}
              onChange={(e) => setTexts((s) => ({ ...s, [t.key]: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') search(); }}
            />
          </div>
        ))}
        <button type="button" className={styles.btn} onClick={search} disabled={loading}>
          {loading ? '조회 중…' : '조회'}
        </button>
        <button type="button" className={styles.btnGhost} onClick={() => setTexts({})}>
          조건 초기화
        </button>
      </div>

      {tab.hint && <p className={styles.hint}>{tab.hint}</p>}

      <div className={styles.meta}>
        <span>원본 화면 PgmSeq {tab.origin} · {tab.title}</span>
        {data && <span>{data.rowCount.toLocaleString('ko-KR')}건</span>}
        {data?.truncated && (
          <span className={styles.warn}>
            최대 {(data.maxRows ?? 0).toLocaleString('ko-KR')}건까지만 표시합니다 — 이후 자료는 잘렸습니다.
            기간을 좁히거나 조건을 추가해 주세요.
          </span>
        )}
      </div>

      {error && <p className={styles.err}>{error}</p>}

      {data && (
        <div className={styles.tblWrap}>
          <table className={styles.tbl}>
            <thead>
              <tr>
                <th>No</th>
                {cols.map((c) => <th key={c.key}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className={styles.num}>{i + 1}</td>
                  {cols.map((c) => (
                    <td key={c.key} className={c.num ? styles.num : undefined}>
                      {c.num ? fmtNum(r[c.key])
                        : c.ymd ? fmtYmd(r[c.key])
                          : c.bool ? fmtBool(r[c.key])
                            : (r[c.key] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td className={styles.empty} colSpan={cols.length + 1}>조회된 자료가 없습니다.</td></tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot className={styles.tfoot}>
                <tr>
                  <td>합계</td>
                  {cols.map((c) => (
                    <td key={c.key} className={c.num ? styles.num : undefined}>
                      {c.num ? fmtNum(totals[c.key]) : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
