// 상단 툴바 — 화면명 + 모드 배지(점프 수신 N건 / 단독 조회) + 저장(disabled, Task 12) + buyreq 복귀 + 게이트 배지.
// 저장은 이 태스크에서 렌더만 하고 비활성(읽기 배선). 게이트 배지는 status API(index.js 1회 fetch) 결과를 표시.
import styles from './PuPoReq.module.css';

export default function Toolbar({ mode, jumpCount = 0, writeEnabled, loading }) {
  const modeLabel = mode === 'jump' ? `점프 수신 ${jumpCount.toLocaleString()}건` : '단독 조회';

  return (
    <div className={styles.toolbar}>
      <span className={styles.title}>구매요청</span>
      <span className={styles.modeBadge}>
        {modeLabel}{loading ? ' · 조회 중…' : ''}
      </span>

      <span className={styles.toolbarSpacer} />

      {/* 저장 — Task 12에서 활성. 지금은 렌더만 하고 비활성(읽기 전용). */}
      <button type="button" className={styles.toolbarBtn} disabled title="Task 12에서 활성">
        저장
      </button>

      <a className={styles.backLink} href="/bom-hub-buyreq">← buyreq로 돌아가기</a>

      <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
        {writeEnabled ? '쓰기 활성 (POREQ_WRITE_ENABLED)' : '조회 전용 — 쓰기 게이트 OFF'}
      </span>
    </div>
  );
}
