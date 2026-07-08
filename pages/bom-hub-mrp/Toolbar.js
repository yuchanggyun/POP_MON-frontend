// 툴바 — 원본 라이브 버튼만 재현 (조회는 FilterBar, 창고재고는 SS3 StkQty 더블클릭 — agent4 §3)
// 쓰기 게이트 OFF면 쓰기 버튼 전부 비활성 + 배지 표시.
import styles from './BomHubMrp.module.css';

export default function Toolbar({ user, onPickUser, writeEnabled, canWrite = {}, dirty = {}, actions, busy }) {
  const wOff = !writeEnabled || busy;
  return (
    <div className={styles.toolbar}>
      <span>담당자:</span>
      <span className={styles.userChip} onClick={onPickUser}>{user ? `${user.UserName} (${user.UserId})` : '선택'}</span>
      <button className={styles.toolBtn} disabled={wOff || !user || dirty.master === 0} onClick={actions.onConfirm}>
        MRP확정저장{dirty.master ? ` (${dirty.master})` : ''}
      </button>
      <button className={styles.dangerBtn} disabled={wOff || !user || !canWrite.masterSelected} onClick={actions.onMrpDelete}>
        MRP생성내역삭제
      </button>
      <button className={styles.toolBtn} disabled={wOff || !user || dirty.items === 0} onClick={actions.onItemSave}>
        자재집계내역저장{dirty.items ? ` (${dirty.items})` : ''}
      </button>
      <button className={styles.dangerBtn} disabled={wOff || !user || canWrite.itemChecked === 0} onClick={actions.onItemDelete}>
        자재집계삭제{canWrite.itemChecked ? ` (${canWrite.itemChecked})` : ''}
      </button>
      <button className={styles.toolBtn} disabled={!canWrite.itemSelected} onClick={actions.onRevStock}>리비전 재고</button>
      <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
        {writeEnabled ? '쓰기 활성 (MRP_WRITE_ENABLED)' : '조회 전용 — 쓰기 게이트 OFF'}
      </span>
    </div>
  );
}
