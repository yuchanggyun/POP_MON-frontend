// 상단 툴바 — 조회 · 자재생산PBOM조회는 활성(읽기전용). 쓰기(Task 10)·점프(후속)는 이 태스크에선 전부 비활성.
import styles from './BomHubBuyReq.module.css';

const LATER = '후속 단계에서 활성화'; // 비활성 버튼 공통 툴팁

// 쓰기(Task 10) / 점프(후속) — 이 태스크에선 렌더만 하고 비활성
const DISABLED_BTNS = [
  { key: 'poSave', label: '구매-생산여부저장', note: '쓰기 · Task 10' },
  { key: 'mrpAgg', label: 'MRP자재집계실행', note: '쓰기 · Task 10' },
  { key: 'orderSave', label: '수주정보저장', note: '쓰기 · Task 10' },
  { key: 'poReq', label: '구매요청', note: '점프 · 후속' },
  { key: 'invoice', label: '거래명세서', note: '점프 · 후속' },
  { key: 'poUser', label: '구매담당자', note: '점프 · 후속' },
];

export default function Toolbar({ onQuery, canQuery, onAggregate, canAggregate, loading }) {
  return (
    <div className={styles.toolbar}>
      <button type="button" className={styles.toolbarBtn}
              onClick={onQuery} disabled={!canQuery || loading} title="선택한 사양구조의 제품/수주정보 다시 조회">
        조회
      </button>
      <button type="button" className={`${styles.toolbarBtn} ${styles.toolbarBtnPrimary}`}
              onClick={onAggregate} disabled={!canAggregate || loading} title="체크한 제품(호기)들의 자재생산BOM을 한 번에 집계 조회">
        자재생산PBOM조회
      </button>

      <span className={styles.toolbarSpacer} />

      {DISABLED_BTNS.map((b) => (
        <button key={b.key} type="button" className={styles.toolbarBtn}
                disabled title={`${b.label} — ${LATER} (${b.note})`}>
          {b.label}
        </button>
      ))}
      <span className={styles.toolbarNote}>쓰기·점프 기능은 후속 단계에서 연결됩니다</span>
    </div>
  );
}
