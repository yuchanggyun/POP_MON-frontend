// app/(protected)/monit/_shared/_config/layoutTypes.ts
//
// 사업부 공용 그리드 레이아웃 타입.
// 값(어느 공정을 어디에 놓을지)은 사업부별 config 가 갖는다.
//   CP : monit/cp/_config/monitoringLayout.ts · monit/cp/daily/grid/status/_config/statusLayout.ts
//   DR : monit/dr/_config/drLayout.ts

export type LayoutSection = {
  key: string;
  title: string;
  rows: number; // 이 섹션이 차지하는 행의 개수
  cols: number; // 이 섹션이 차지하는 열의 개수
  gridRow: string; // CSS Grid의 grid-row 값 (예: "1 / 3")
  gridColumn: string; // CSS Grid의 grid-column 값 (예: "1 / 7")
  procKeys: string[]; // driveUnitAssembly, mainAssembly 등의 키
  accent: string;
  tint: string;
  variant?: "normal" | "compact" | "minimal"; // GridCell 레이아웃 variant
  zone?: "left" | "right";
  // 셀에 공정명을 함께 표시한다. 여러 공정을 한 섹션에 묶는 '기타공정'처럼
  // 모델/시리얼만으로는 어느 공정인지 알 수 없는 섹션에 켠다.
  showProcessName?: boolean;
  // 섹션 칸수(rows × cols)를 넘겨도 잘라내지 않고 행을 늘려 전부 표시한다.
  showAll?: boolean;
};
