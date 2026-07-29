// app/(protected)/pd/_shared/types.ts
// PD(생산모듈 제뉴인 원본) 조회화면 공용 스펙 타입.
//
// 화면마다 SP 입력 계약이 다르므로(같은 계열이어도 철자·타입이 뒤바뀐다 — 백엔드 registry 주석 참조)
// 필터 필드를 화면별 **데이터**로 선언하고 렌더는 공용 컴포넌트가 담당한다.
// 스펙은 서버 컴포넌트(page.tsx)에서 클라이언트로 넘어가므로 **직렬화 가능한 값만** 담는다(함수 금지).

/** 필터 위젯 종류. 백엔드 DTO 검증(queryText/queryInt/queryDecimal)과 1:1로 맞춘다. */
export type FieldKind = "text" | "int" | "decimal" | "check";

export interface FieldSpec {
  /** 쿼리스트링 키 (백엔드 DTO가 읽는 camelCase 이름) */
  name: string;
  label: string;
  kind: FieldKind;
  /** 비면 조회를 막는다. 백엔드도 400으로 막지만, 왕복 전에 알려주는 편이 낫다 */
  required?: boolean;
  /** 문자 입력 상한. 백엔드는 SP OPENXML WITH 절 폭을 상한으로 쓴다 — 같은 값을 넣을 것 */
  maxLength?: number;
  placeholder?: string;
  /** 입력칸 폭(tailwind width 클래스). 미지정 시 기본값 */
  width?: string;
  /** 필드 밑에 붙는 짧은 설명(예: "0은 전체가 아니라 사업장 0번") */
  hint?: string;
}

export interface ColumnSpec {
  key: string;
  caption: string;
  align: "left" | "right";
}

export interface ScreenSpec {
  /** ERP 원본 화면 PgmSeq — 화면 하단 출처 표기에 쓴다 */
  pgmSeq: number;
  title: string;
  /** 백엔드 경로 (예: `/api/pd/bom/list`) */
  endpoint: string;
  /** 원본 SP명 — 출처 표기용 */
  sp: string;
  fields: FieldSpec[];
  /** 표시 컬럼. 비우면 응답 첫 행의 키에서 자동 생성한다(동적 컬럼 SP 대비) */
  columns?: ColumnSpec[];
  /** 화면 상단 안내 배너 (성능 주의·원본 동작 차이 등) */
  notice?: string;
  /**
   * 최소 1개는 입력해야 조회를 허용할 조건들.
   * 원본이 무조건 전체조회를 허용하더라도 웹에서 그대로 두면 브라우저가 멈추는 화면에 쓴다.
   */
  requireAnyOf?: string[];
  /** requireAnyOf 위반 시 보여줄 문구 */
  requireAnyOfMessage?: string;
}
