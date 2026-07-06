export const COLORS = {
  // Primary
  primary: { dark: '#1F4040', border: '#2C5555' },

  // Semantic
  success: { main: '#2E7D32', bg: '#E8F5E9', border: '#81C784' },
  info: { main: '#42A5F5', bg: '#E8F4F8', border: '#90CAF9' },
  warning: { main: '#E65100', bg: '#FFF4E6', border: '#FFD54F' },
  error: { main: '#C62828', bg: '#FFEBEE', border: '#EF5350' },

  // Neutral
  text: { primary: '#2C3E50', secondary: '#5F6C7B', muted: '#95A5B8' },
  background: { main: '#F5F7FA', card: '#FFFFFF', dark: '#1F4040' },
};

// 공정별 배경 색상 (자동차 제조업 컨셉 - 차분하고 전문적인 색상)
export const PROC_COLORS = [
  '#E8F4F8', // 연한 청록
  '#E3F2E8', // 연한 민트
  '#E8EEF4', // 연한 블루그레이
  '#F0EDE8', // 연한 베이지
  '#E8E8F0', // 연한 라벤더그레이
  '#E3F4F4', // 연한 시안
  '#F0F0E8', // 연한 아이보리
  '#E8F4ED', // 연한 그린그레이
  '#F0E8EC', // 연한 로즈그레이
  '#E4F4FF', // 연한 스카이블루
  '#E4FFF4', // 연한 민트
  '#F4E8F0', // 연한 핑크그레이
  '#F0F4E8', // 연한 옐로우그레이
];

// 공정별 강조 색상
export const PROC_ACCENT_COLORS = [
  '#5B8C9F', // 청록
  '#6B9B7F', // 민트그린
  '#5B7C9F', // 블루그레이
  '#9B8B6F', // 브라운그레이
  '#7B7B9F', // 퍼플그레이
  '#5B9B9B', // 틸
  '#9B9B6F', // 올리브
  '#6B9B8B', // 시그린
  '#9B6B7B', // 로즈그레이
  '#4A7C9F', // 진한 블루
  '#5B9B7F', // 진한 그린
  '#9B6B8F', // 핑크그레이
  '#9B9B5B', // 옐로우그린
];

// 통계 배지용 색상
export const STAT_COLORS = {
  process: '#2C5282',
  workers: '#C05621',
  standard: '#047857',
  hours: '#B83280',
};

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 };
export const FONT_SIZE = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24, xxl: 32, display: 35 };
export const RADIUS = { sm: 4, md: 6, lg: 8, xl: 10, full: 999 };
export const SHADOW = {
  sm: '0 1px 3px rgba(0,0,0,0.06)',
  md: '0 2px 6px rgba(44,62,80,0.08)',
  lg: '0 4px 12px rgba(0,0,0,0.12)',
};

// 레이아웃 상수
export const LAYOUT = {
  headerHeight: 72,
  gap: 12,
  rowHeight: 180,
  paddingH: 16,
  refreshMs: 10000,
};
