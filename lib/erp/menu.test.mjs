import { test } from 'node:test';
import assert from 'node:assert';
import { buildTree } from './menu.mjs';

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
