import { COLORS, SPACING, FONT_SIZE, RADIUS } from '../styles/design-tokens';

/**
 * StatusBadge - Displays a status indicator with label
 * @param {Object} props
 * @param {'complete'|'producing'|'waiting'} props.status - Status type
 * @param {string} props.label - Optional custom label text
 */
export default function StatusBadge({ status, label }) {
  const statusConfig = {
    complete: {
      background: COLORS.success.bg,
      border: COLORS.success.border,
      dotColor: COLORS.success.main,
      textColor: COLORS.success.main,
      defaultLabel: '완료',
      ariaLabel: '작업 완료',
    },
    producing: {
      background: COLORS.info.bg,
      border: COLORS.info.border,
      dotColor: COLORS.info.main,
      textColor: COLORS.info.main,
      defaultLabel: '진행중',
      ariaLabel: '작업 진행 중',
    },
    waiting: {
      background: COLORS.warning.bg,
      border: COLORS.warning.border,
      dotColor: COLORS.warning.main,
      textColor: COLORS.warning.main,
      defaultLabel: '대기',
      ariaLabel: '대기 중',
    },
  };

  const config = statusConfig[status] || statusConfig.waiting;
  const displayLabel = label || config.defaultLabel;

  const containerStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: SPACING.xs,
    padding: `${SPACING.xs}px ${SPACING.sm}px`,
    backgroundColor: config.background,
    border: `1px solid ${config.border}`,
    borderRadius: RADIUS.sm,
    fontSize: FONT_SIZE.xs,
    fontWeight: 500,
  };

  const dotStyle = {
    width: 8,
    height: 8,
    borderRadius: '50%',
    backgroundColor: config.dotColor,
    animation: status === 'producing' ? 'pulse 1.5s ease-in-out infinite' : 'none',
  };

  const textStyle = {
    color: config.textColor,
  };

  return (
    <span style={containerStyle} role="status" aria-label={config.ariaLabel}>
      <span style={dotStyle} aria-hidden="true" />
      <span style={textStyle}>{displayLabel}</span>
    </span>
  );
}
