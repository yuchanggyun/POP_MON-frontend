// 재고 팝업 2종 (원본 팝업 재현 — agent3/probe_wh_popup 실측):
//  rev: 리비전재고 2003700 — 입력 ItemNo(수정 가능), 출력 ItemNo/StkQty. "1시간 단위 자동 업데이트" 라벨 재현.
//  wh : 창고재고 2003706 — SS3 StkQty 더블클릭 진입, 출력 ItemNo/WHName/WHSeq/StkQty.
import { useEffect, useState } from 'react';
import styles from './BomHubMrp.module.css';
import { fmtQty } from '../../lib/mrpCodes.mjs';

const TITLES = { rev: 'BOMHub 리비전재고 조회', wh: 'BOMHub 창고재고 조회' };

export default function StockModal({ stock, bizUnit, onClose }) {
  const [itemNo, setItemNo] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState(null);

  const search = (no) => {
    if (!no) return;
    setRows(null); setErr(null);
    const q = new URLSearchParams({ kind: stock.kind, itemNo: no, bizUnit: String(bizUnit ?? 0) });
    fetch(`/api/bom-hub-mrp/stock?${q}`)
      .then((r) => r.json())
      .then((j) => (j.ok ? setRows(j.data.rows) : setErr(j.error)))
      .catch(() => setErr('재고 조회 실패'));
  };

  useEffect(() => {
    if (stock) { setItemNo(stock.itemNo); search(stock.itemNo); }
  }, [stock]); // eslint-disable-line react-hooks/exhaustive-deps
  // ESC 키 닫기 — stock(열림 상태)일 때만 리스너 등록, cleanup 필수 (unmount·stock 변경 시 잔존 방지)
  useEffect(() => {
    if (!stock) return undefined;
    const onKeyDown = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [stock, onClose]);

  if (!stock) return null;
  const isRev = stock.kind === 'rev';
  return (
    <div className={styles.modalBack} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHead}>
          <span>{TITLES[stock.kind]}</span>
          <button className={styles.modalClose} onClick={onClose}>✕</button>
        </div>
        <div className={styles.modalBody}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <span>자재번호</span>
            <input value={itemNo} onChange={(e) => setItemNo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search(itemNo.trim())} />
            <button className={styles.toolBtn} onClick={() => search(itemNo.trim())}>조회</button>
          </div>
          {err && <div className={styles.error}>{err}</div>}
          {rows && (
            <table className={styles.grid}>
              <thead>
                <tr>{isRev
                  ? <><th>자재번호</th><th>현재고</th></>
                  : <><th>자재번호</th><th>창고</th><th>창고Seq</th><th>현재고</th></>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.ItemNo}</td>
                    {!isRev && <td>{r.WHName}</td>}
                    {!isRev && <td>{r.WHSeq}</td>}
                    <td className={styles.num}>{fmtQty(r.StkQty)}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={isRev ? 2 : 4} className={styles.empty}>재고 없음</td></tr>}
              </tbody>
            </table>
          )}
          {isRev && <div style={{ marginTop: 8, color: '#888' }}>※ 재고 수량은 1시간 단위로 자동 업데이트 됩니다</div>}
        </div>
      </div>
    </div>
  );
}
