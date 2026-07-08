import { getPool } from '../db.mjs';

export function mapCompanyRows(rows) {
  return rows.map((r) => ({ companySeq: r.CompanySeq, companyName: r.CompanyName }));
}

export async function listCompanies() {
  const pool = await getPool();
  const rs = await pool.request().query(
    'SELECT CompanySeq, CompanyName FROM _TCACompany ORDER BY OrderSeq, CompanySeq'
  );
  return mapCompanyRows(rs.recordset);
}
