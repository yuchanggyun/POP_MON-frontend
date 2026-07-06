import { COLORS, RADIUS } from '../styles/design-tokens';

/**
 * ProgressBar - Accessible progress indicator
 * @param {Object} props
 * @param {number} props.value - Progress value (0-100)
 * @param {'complete'|'producing'|'waiting'|'default'} props.status - Status for color coding
 * @param {number} props.height - Bar height in pixels (default: 8)
 * @param {string} props.label - Accessible label for the progress bar
 */
export default function ProgressBar({
  value,
  status = 'default',
  height = 8,
  label = '진행률'
}) {
  const normalizedValue = Math.max(0, Math.min(100, value));

  const statusColors = {
    complete: COLORS.success.main,
    producing: COLORS.info.main,
    waiting: COLORS.warning.main,
    default: COLORS.primary.border,
  };

  const fillColor = statusColors[status] || statusColors.default;

  const containerStyle = {
    width: '100%',
    height: height,
    backgroundColor: COLORS.background.main,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    border: `1px solid ${COLORS.primary.border}`,
  };

  const fillStyle = {
    width: `${normalizedValue}%`,
    height: '100%',
    backgroundColor: fillColor,
    borderRadius: RADIUS.sm,
    transition: 'width 0.3s ease-in-out',
  };

  return (
    <div
      role="progressbar"
      aria-valuenow={normalizedValue}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${label}: ${normalizedValue}%`}
      style={containerStyle}
    >
      <div style={fillStyle} />
    </div>
  );
}
