// breakerInventory 순수함수 단위 테스트 (node:test)
// 실행: cd frontend && node --test lib/breakerInventory.test.mjs
import { test } from 'node:test';
import assert from 'node:assert';
import { classifyPart, PROC_MAP, resolveModelFromItemNo, kijongFromItemNo, resolveModel } from './breakerInventory.mjs';

test('part aliases — 4부품 별칭 매핑', () => {
  assert.equal(classifyPart('EHB03_BACK HEAD가공'), '백헤드');
  assert.equal(classifyPart('EXB06-피스톤가공공정'), '피스톤');
  assert.equal(classifyPart('TF-100-F/Head 열처리공정'), '프론트헤드');
  assert.equal(classifyPart('CYLINDER'), '실린더');
  assert.equal(classifyPart('EHB03UB_CYLINDER가공'), '실린더');
  assert.equal(classifyPart('FRONT HEAD_열처리'), '프론트헤드');
  assert.equal(classifyPart('BACK HEAD'), '백헤드');
  assert.equal(classifyPart('실린더'), '실린더');
  assert.equal(classifyPart('B/HEAD'), '백헤드');
  assert.equal(classifyPart('F/H'), '프론트헤드');
});

test('part aliases — 미매칭은 기타 (방어용, 실측 0건)', () => {
  assert.equal(classifyPart('UNKNOWN PART'), '기타');
  assert.equal(classifyPart(''), '기타');
  assert.equal(classifyPart(null), '기타');
  assert.equal(classifyPart(undefined), '기타');
});

test('proc map — 공정 코드 매핑', () => {
  assert.equal(PROC_MAP[256], '가공');
  assert.equal(PROC_MAP[257], '열처리');
  assert.equal(PROC_MAP[258], '연삭');
  assert.equal(PROC_MAP[266], '가공+열처리');
});

test('kijongFromItemNo — 완성품 품번에서 기종 코드(도면/사양 접미 제거)', () => {
  // pre-first-dash 모델은 그대로
  assert.equal(kijongFromItemNo('EHB03-BA.XXX'), 'EHB03');
  assert.equal(kijongFromItemNo('EHB03-NS130A.XXX'), 'EHB03');
  assert.equal(kijongFromItemNo('EHB04H-SLA.XXX'), 'EHB04H');
  assert.equal(kijongFromItemNo('EXB05-NS.XXX'), 'EXB05');
  // TF 계열은 2번째 세그먼트까지가 기종 (첫 '-'로 자르면 안 됨)
  assert.equal(kijongFromItemNo('TF-06-BA.XXX'), 'TF-06');
  assert.equal(kijongFromItemNo('TF-05H-NL305A.XXX'), 'TF-05H');
  assert.equal(kijongFromItemNo('TF-100-BA.XXX'), 'TF-100');
  assert.equal(kijongFromItemNo('TF-22C-BA.XXXA'), 'TF-22C');
  // 공백 포함 N-시리즈
  assert.equal(kijongFromItemNo('EHB N505A-NS200A.XXX'), 'EHB N505A');
  assert.equal(kijongFromItemNo('EHB N514E-NA.XXX'), 'EHB N514E');
  // ' (변형)' 꼬리 제거
  assert.equal(kijongFromItemNo('RHB305-VNA (R)'), 'RHB305');
  assert.equal(kijongFromItemNo('RHB305-ENS (200B)'), 'RHB305');
  // 3PNS 스펙, _HALF 꼬리
  assert.equal(kijongFromItemNo('EHB03-3PNS120A.XXX_HALF'), 'EHB03');
  // -E 변형은 유지(순수 도면코드 아님)
  assert.equal(kijongFromItemNo('RHB305-E-NS200C.XXX'), 'RHB305-E');
  // AX000-#### 는 도면코드 아님 → 유지
  assert.equal(kijongFromItemNo('AX000-0918'), 'AX000-0918');
  // 빈값
  assert.equal(kijongFromItemNo(''), null);
  assert.equal(kijongFromItemNo(null), null);
});

test('resolveModel — BOM 기종이 최우선, 없으면 기존 휴리스틱 폴백', () => {
  // bomModel 있으면 그대로 채택(planModel/품명/품번 무시)
  assert.equal(resolveModel({ bomModel: 'EHB04', planModel: 'ZZZ', itemName: 'X_피스톤가공', itemNo: 'XP-AB-1' }), 'EHB04');
  // bomModel 없으면 planModel
  assert.equal(resolveModel({ planModel: 'EHB03', itemName: 'X', itemNo: 'XP-AB-1' }), 'EHB03');
  // bomModel/planModel 없으면 품명 XP-AB 접두
  assert.equal(resolveModel({ itemName: 'EHB05_BACK HEAD가공', itemNo: 'XP-AB-9' }), 'EHB05');
  // 모두 없으면 품번 접두(258 폴백)
  assert.equal(resolveModel({ itemName: 'BACK HEAD', itemNo: 'AB034-0099D' }), 'AB034');
  // 완전 미해석
  assert.equal(resolveModel({ itemName: 'BACK HEAD', itemNo: 'XP-AB-000123' }), '미상');
});

test('resolveModelFromItemNo — 258 품번 접두(폴백 기종키)', () => {
  // 'AB034-0099D' -> 'AB034', 'B060-1001C' -> 'B060'
  assert.equal(resolveModelFromItemNo('AB034-0099D'), 'AB034');
  assert.equal(resolveModelFromItemNo('B060-1001C'), 'B060');
  assert.equal(resolveModelFromItemNo('AB062-0113B'), 'AB062');
  assert.equal(resolveModelFromItemNo('B252-0001'), 'B252');
  // XP-AB 가상 반제품 품번은 폴백 대상 아님 → null
  assert.equal(resolveModelFromItemNo('XP-AB-000123'), null);
  assert.equal(resolveModelFromItemNo(''), null);
  assert.equal(resolveModelFromItemNo(null), null);
});
