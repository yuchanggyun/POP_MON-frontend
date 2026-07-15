// ③ 미조치 전용 — 본부장 지시(주 1회 공지) 대응. 호기 경계를 넘어 평면 나열 + 페이지네이션.
import { useState, useEffect, useRef } from 'react';
import { buildManageGroupName } from '../../lib/specPrepCodes.mjs';
import s from './BomHubPrep.module.css';

const PAGE_SIZE = 100;

export default function PendingView({ bizUnit, specSeq }) {
  const [data, setData] = useState({ rows: [], total: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const pendingReqSeq = useRef(0);

  // 필터 변경 시 렌더링 중 page를 리셋 — fetch effect가 stale page를 관측하는 것 방지 (React "adjust state during render" 패턴)
  const filterKey = `${bizUnit}|${specSeq}`;
  const [prevFilter, setPrevFilter] = useState(filterKey);
  if (prevFilter !== filterKey) {
    setPrevFilter(filterKey);
    setPage(1);
  }

  useEffect(() => {
    const seq = ++pendingReqSeq.current; // 이 요청의 토큰 — 응답 도착 시 최신 요청만 상태 반영
    setError('');
    fetch(`/api/bom-hub-prep/pending?bizUnit=${bizUnit}&specSeq=${specSeq}&page=${page}&pageSize=${PAGE_SIZE}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== pendingReqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setData(j.data); else setError(j.error);
      })
      .catch(() => {
        if (seq !== pendingReqSeq.current) return;
        setError('미조치 조회 실패');
      });
  }, [bizUnit, specSeq, page]);

  const maxPage = Math.max(1, Math.ceil((data.total || 0) / PAGE_SIZE));

  return (
    <section>
      <div className={s.toolbar}>
        <strong>구매 미조치 {data.total}건</strong>
        <span className={s.note}>사양품번은 제공됐으나 구매 단계 미체크 · 미출하 호기 한정</span>
      </div>
      {error && <p className={s.error}>{error}</p>}
      <table className={s.table}>
        <thead>
          <tr><th>제작호기</th><th>판매지역</th><th>구분</th><th>관리그룹</th><th>설명</th><th>사양품번</th></tr>
        </thead>
        <tbody>
          {data.rows.map((r, i) => (
            <tr key={`${r.OrderInfoSeq}|${r.ControlNo}|${i}`}>
              <td className={s.serial}>{r.SerialNo}</td>
              <td>{r.SalesArea}</td>
              <td>{r.GroupKindName}</td>
              <td>{buildManageGroupName(r.ControlNo, r.ManageCodeName)}</td>
              <td>{r.SpecDetailNameK}</td>
              <td>{r.ItemNo}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className={s.pager}>
        <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>이전</button>
        <span>{page} / {maxPage}</span>
        <button disabled={page >= maxPage} onClick={() => setPage((p) => p + 1)}>다음</button>
      </div>
    </section>
  );
}
