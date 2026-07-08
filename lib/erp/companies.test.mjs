import { test } from 'node:test';
import assert from 'node:assert';
import { mapCompanyRows } from './companies.mjs';

test('mapCompanyRows — DB행을 UI형으로', () => {
  const rows = [{ CompanySeq: 1, CompanyName: '㈜현대에버다임' }, { CompanySeq: 2, CompanyName: '타법인' }];
  assert.deepEqual(mapCompanyRows(rows), [
    { companySeq: 1, companyName: '㈜현대에버다임' },
    { companySeq: 2, companyName: '타법인' },
  ]);
});
