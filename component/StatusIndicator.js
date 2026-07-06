import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../styles/design-tokens';

/**
 * StatusIndicator - 실시간 상태 표시 컴포넌트
 * @param {Object} props
 * @param {boolean} props.isPaused - 일시정지 상태
 * @param {boolean} props.isUpdating - 갱신 중 상태
 * @param {boolean} props.isLoading - 로딩 상태
 * @param {string} props.lastUpdatedText - 마지막 업데이트 시간 텍스트
 */
export default function StatusIndicator({
  isPaused = false,
  isUpdating = false,
  isLoading = false,
  lastUpdatedText = '-'
}) {
  const getStatusConfig = () => {
    if (isPaused) {
      return {
        label: '⏸ 일시정지',
        background: COLORS.warning.bg,
        border: COLORS.warning.border,
        color: COLORS.warning.main,
        ariaLabel: '데이터 갱신 일시정지됨',
      };
    }
    if (isLoading || isUpdating) {
      return {
        label: '↻ 갱신중',
        background: COLORS.info.bg,
        border: COLORS.info.border,
        color: '#1B5E6F',
        ariaLabel: '데이터 갱신 중',
      };
    }
    return {
      label: '● 실시간',
      background: COLORS.success.bg,
      border: COLORS.success.border,
      color: COLORS.success.main,
      ariaLabel: '실시간 데이터 연결됨',
    };
  };

  const config = getStatusConfig();

  const containerStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: SPACING.sm,
  };

  const badgeStyle = {
    padding: `${SPACING.xs + 1}px ${SPACING.md + 2}px`,
    borderRadius: RADIUS.md,
    background: config.background,
    border: `1.5px solid ${config.border}`,
    fontWeight: 700,
    fontSize: FONT_SIZE.lg,
    color: config.color,
    letterSpacing: '0.5px',
  };

  const timeStyle = {
    fontSize: FONT_SIZE.sm - 1,
    color: COLORS.text.secondary,
    fontWeight: 600,
    fontFamily: 'monospace',
  };

  return (
    <div style={containerStyle}>
      <span
        style={badgeStyle}
        role="status"
        aria-live="polite"
        aria-label={config.ariaLabel}
      >
        {config.label}
      </span>
      <span style={timeStyle} aria-label={`마지막 업데이트: ${lastUpdatedText}`}>
        ⏱ {lastUpdatedText}
      </span>
    </div>
  );
}
