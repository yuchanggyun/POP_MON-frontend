import { test } from 'node:test';
import assert from 'node:assert';
import { buildTree, applyPermission } from './menu.mjs';

test('buildTree — 기능>폴더>하위폴더>화면 계층 + 정렬', () => {
  const functions = [{ MenuFunctionSeq: 107, MenuFunctionName: '영업', MenuFunctionSort: 2 }];
  const processes = [
    { MenuFunctionSeq: 107, MenuProcessSeq: 10, ParentMenuProcessSeq: 0, MenuProcessName: '수주', ProcessSort: 1 },
    { MenuFunctionSeq: 107, MenuProcessSeq: 11, ParentMenuProcessSeq: 10, MenuProcessName: '수주입력폴더', ProcessSort: 1 },
  ];
  const leaves = [
    { MenuFunctionSeq: 107, MenuProcessSeq: 11, MenuSeq: 1, PgmSeq: 5001, PgmId: 'FrmSLOrder', Caption: '수주등록', PgmType: 7, secu: '1' },
  ];
  const tree = buildTree({ functions, processes, leaves });
  assert.equal(tree[0].name, '영업');
  assert.equal(tree[0].children[0].name, '수주');
  assert.equal(tree[0].children[0].children[0].name, '수주입력폴더');
  assert.equal(tree[0].children[0].children[0].children[0].pgmId, 'FrmSLOrder');
  assert.equal(tree[0].children[0].children[0].children[0].leaf, true);
});

test('applyPermission — 접근불가 리프 제거 + 빈폴더 제거 + 읽기전용 표시', () => {
  const tree = [{
    kind: 'function', seq: 107, name: '영업', sort: 2, children: [
      { kind: 'folder', seq: 10, name: '수주', sort: 1, children: [
        { kind: 'leaf', leaf: true, pgmSeq: 5001, pgmId: 'A', name: '가', children: [] },
        { kind: 'leaf', leaf: true, pgmSeq: 5002, pgmId: 'B', name: '나', children: [] },
      ] },
      { kind: 'folder', seq: 20, name: '빈폴더', sort: 2, children: [
        { kind: 'leaf', leaf: true, pgmSeq: 9999, pgmId: 'Z', name: '없음', children: [] },
      ] },
    ],
  }];
  const secu = new Map([[5001, '1'], [5002, '2']]); // 9999 없음
  const out = applyPermission(tree, secu);
  const sales = out[0].children[0];
  assert.equal(sales.children.length, 2);
  assert.equal(sales.children[1].readonly, true); // 5002 읽기전용
  assert.equal(out[0].children.length, 1);        // '빈폴더' 제거됨
});
