/**
 * frontend/lib/__smoke__/bomHubQueryPhase5Parity.mjs
 * 실행: cd frontend && node lib/__smoke__/bomHubQueryPhase5Parity.mjs
 *
 * Phase 5 parity gate — BOMHub 조회(/bom-hub-query + /bom-hub-order-result) 웹 산출물의
 * ERP 화면 정합성 최종 검증. READ-ONLY 전용 (조회 SP만 EXEC, 전 whitelisted).
 *
 * 검증 두 축:
 *   ① 웹-레이어 충실도 — 앱 lib 경로(queryDivisionPbom/queryOrderResult, 정규화 후) vs
 *      독립적으로 구성한 raw XML 봉투 + 직접 EXEC(정규화 전) 를 같은 키로 각각 호출해
 *      row count + 컬럼별 값을 diff. lib이 사용하는 pickPbomColumns/조립 로직을 그대로
 *      재호출하지 않고 이 스크립트 안에서 직접 손으로 비교 로직을 작성해
 *      "같은 버그를 두 번 재현"하는 자기순환 검증을 피한다.
 *   ② 내부 일관성 — 웹 산출물 자체가 상식적으로 깨지지 않았는지(행수>0, 핵심 컬럼 비퇴화,
 *      PO상태 유효값, 명백히 깨진 행 없음).
 *
 * 결과는 JSON으로 stdout에 출력(파일로 리다이렉트해 리포트/워크시트 작성에 재사용).
 */
import { getPool, sql } from '../db.mjs';
import { queryDivisionPbom } from '../bomHubQuery.mjs';
import { queryOrderResult } from '../bomHubOrderResult.mjs';
import { DIVISION_SP, ORDER_RESULT_SP } from '../bomHubQueryCodes.mjs';
import { PO_STATUS } from '../bomHubCodes.mjs';

const PGM_SEQ_DEFAULT = 2003435; // ksXml.mjs PGM_SEQ 기본값 재현(독립 구성 — import하지 않음)

function escapeXml(v) {
  if (v === null || v === undefined) return '';
  return String(v)
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
function rawEnvelope(blockName, fields) {
  const inner = Object.entries(fields).map(([k, v]) => `<${k}>${escapeXml(v)}</${k}>`).join('');
  return `<ROOT><${blockName}>${inner}</${blockName}></ROOT>`;
}

/** 독립 raw EXEC — ksXml.mjs의 execQuerySp/execQuerySpAllRecordsets를 호출하지 않고 직접 구성 */
async function rawExecAllRecordsets(pool, spName, serviceSeq, block, fields, pgmSeq = PGM_SEQ_DEFAULT) {
  const xml = rawEnvelope(block, fields);
  const req = pool.request();
  req.input('xmlDocument', sql.NVarChar(sql.MAX), xml);
  req.input('xmlFlags', sql.Int, 2);
  req.input('ServiceSeq', sql.Int, serviceSeq);
  req.input('WorkingTag', sql.NVarChar(10), 'Q');
  req.input('CompanySeq', sql.Int, 1);
  req.input('LanguageSeq', sql.Int, 1);
  req.input('UserSeq', sql.Int, 0);
  req.input('PgmSeq', sql.Int, pgmSeq);
  const result = await req.execute(spName);
  return result.recordsets ?? [];
}

/** 배열 병합(중복 컬럼명) 방어 — bomHubCodes.normalizeCell과 별개로 손으로 재작성(자기순환 회피) */
function firstNonEmpty(v) {
  if (Array.isArray(v)) {
    const hit = v.find((x) => x !== null && x !== undefined && String(x).trim() !== '');
    return hit ?? null;
  }
  return v;
}
function rawFlagToBool(v) {
  return String(firstNonEmpty(v) ?? '').trim() === '1';
}
function rawYmdToIso(v) {
  const s = String(firstNonEmpty(v) ?? '').trim();
  if (!/^\d{8}$/.test(s)) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}
function rawIoChkDateToIso(v) {
  const raw = firstNonEmpty(v);
  if (raw === null || raw === undefined || raw === '') return null;
  const s = raw instanceof Date ? raw.toISOString() : String(raw);
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return m ? m[1] : null;
}

const FLAG_COLS = ['POYn', 'PDYn', 'MatYn', 'IsStop', 'PlmYN', 'InOutCheckYN', 'ConsignedMatYN',
  'IsResQC', 'AddPBOM', 'RequestYN', 'MRPYN', 'ColorCodeYN'];
const YMD_COLS = ['RequestDate'];
const IOCHKDATE_COLS = ['IOChkDate'];
const TEXT_NUM_SAMPLE_COLS = ['ItemNo', 'ItemName', 'Qty', 'NeedQty1', 'PurPrice', 'ParentPartNo',
  'SpecDetailName', 'SpecDetailNameK', 'PurAmt', 'StkQty', 'WHName'];

function diffPbomRow(rawRow, libRow, idx, findings) {
  for (const c of FLAG_COLS) {
    const expected = rawFlagToBool(rawRow[c]);
    if (libRow[c] !== expected) {
      findings.push(`row[${idx}].${c}: raw="${JSON.stringify(rawRow[c])}"→expected=${expected} but lib=${libRow[c]}`);
    }
  }
  for (const c of YMD_COLS) {
    const expected = rawYmdToIso(rawRow[c]);
    if (libRow[c] !== expected) {
      findings.push(`row[${idx}].${c}: raw="${JSON.stringify(rawRow[c])}"→expected=${expected} but lib=${libRow[c]}`);
    }
  }
  for (const c of IOCHKDATE_COLS) {
    const expected = rawIoChkDateToIso(rawRow[c]);
    if (libRow[c] !== expected) {
      findings.push(`row[${idx}].${c}: raw="${JSON.stringify(rawRow[c])}"→expected=${expected} but lib=${libRow[c]}`);
    }
  }
  for (const c of TEXT_NUM_SAMPLE_COLS) {
    const expected = firstNonEmpty(rawRow[c]) ?? null;
    // 숫자/문자 그대로 통과 — 타입 강제변환 없이 값 비교(== 허용: mssql 드라이버가 숫자/문자 타입을 줄 수 있음)
    // eslint-disable-next-line eqeqeq
    if (!(libRow[c] == expected || (expected == null && libRow[c] == null))) {
      findings.push(`row[${idx}].${c}: raw=${JSON.stringify(expected)} lib=${JSON.stringify(libRow[c])}`);
    }
  }
}

function consistencyCheckPbom(rows, label) {
  const anomalies = [];
  if (rows.length === 0) {
    anomalies.push('rowCount=0 — 이 키에서는 웹이 아무 것도 반환하지 않음(이미생성 사양 아닐 가능성)');
    return anomalies;
  }
  const nonNull = (key) => rows.some((r) => r[key] !== null && r[key] !== undefined && String(r[key]).trim() !== '');
  for (const key of ['ItemNo', 'ItemName', 'Qty', 'NeedQty1']) {
    if (!nonNull(key)) anomalies.push(`${key} 전행 NULL/공백 — 퇴화 컬럼 의심`);
  }
  const poYnTrueCount = rows.filter((r) => r.POYn === true).length;
  if (poYnTrueCount > 0) {
    const purPriceNonNull = rows.some((r) => r.POYn === true && r.PurPrice !== null && String(r.PurPrice).trim() !== '');
    if (!purPriceNonNull) anomalies.push('POYn=true 행이 있으나 PurPrice 전부 NULL — 구매단가 퇴화 의심');
  }
  const brokenRows = rows.filter((r) => (r.ItemNo === null || String(r.ItemNo).trim() === '')
    && (r.ItemName !== null && String(r.ItemName).trim() !== ''));
  if (brokenRows.length > 0) anomalies.push(`ItemNo 공백인데 ItemName 존재하는 행 ${brokenRows.length}건 — 조인 결손 의심`);
  return anomalies;
}

async function runPbomTarget(pool, division, key, label) {
  const cfg = DIVISION_SP[division];
  const params = { companySeq: key.companySeq ?? 1, bizUnit: key.bizUnit, specSeq: key.specSeq,
    specSerl: key.specSerl, orderInfoSeq: key.orderInfoSeq };

  const t0 = Date.now();
  const libRows = await queryDivisionPbom(pool, division, params);
  const libSec = ((Date.now() - t0) / 1000).toFixed(1);

  const t1 = Date.now();
  const rawFields = { CompanySeq: params.companySeq, BizUnit: params.bizUnit, SpecSeq: params.specSeq,
    SpecSerl: params.specSerl, OrderInfoSeq: params.orderInfoSeq };
  const rawRecordsets = await rawExecAllRecordsets(pool, cfg.sp, cfg.serviceSeq, cfg.block, rawFields);
  const rawRows = rawRecordsets[0] ?? [];
  const rawSec = ((Date.now() - t1) / 1000).toFixed(1);

  const findings = [];
  if (libRows.length !== rawRows.length) {
    findings.push(`ROWCOUNT MISMATCH: lib=${libRows.length} raw=${rawRows.length}`);
  }
  const n = Math.min(libRows.length, rawRows.length, 10);
  for (let i = 0; i < n; i += 1) diffPbomRow(rawRows[i], libRows[i], i, findings);

  const anomalies = consistencyCheckPbom(libRows, label);

  // PO상태 유효값 체크(POYn=true인 행이 있으면 PO_STATUS 라벨셋과 무관 — POYn/PDYn/IsStop 자체가 flag이므로
  // 별도 코드값 컬럼은 없음. 여기서는 flag 값이 boolean 두 값 중 하나인지만 확인(정규화 실패 시 undefined 방지).
  for (const c of FLAG_COLS) {
    const bad = libRows.some((r) => typeof r[c] !== 'boolean');
    if (bad) anomalies.push(`${c} 컬럼에 non-boolean 값 존재(정규화 실패)`);
  }

  return {
    target: label, division, key, libRowCount: libRows.length, rawRowCount: rawRows.length,
    libSec, rawSec, webLayerFidelity: findings.length === 0 ? 'MATCH' : 'MISMATCH', findings,
    anomalies, sampleRows: libRows.slice(0, 5),
  };
}

async function runOrderResultTarget(pool, key, label) {
  const params = { bizUnit: key.bizUnit, specSeq: key.specSeq, fDate: key.fDate };

  const t0 = Date.now();
  const lib = await queryOrderResult(pool, params);
  const libSec = ((Date.now() - t0) / 1000).toFixed(1);

  const t1 = Date.now();
  const rawFields = { BizUnit: params.bizUnit, SpecSeq: params.specSeq, ModelSeq: 0, FDate: params.fDate };
  const rawRecordsets = await rawExecAllRecordsets(
    pool, ORDER_RESULT_SP.sp, ORDER_RESULT_SP.serviceSeq, ORDER_RESULT_SP.block, rawFields);
  const [rawCols, rawRows, rawValues] = [rawRecordsets[0] ?? [], rawRecordsets[1] ?? [], rawRecordsets[2] ?? []];
  const rawSec = ((Date.now() - t1) / 1000).toFixed(1);

  const findings = [];
  if (lib.columns.length !== rawCols.length) {
    findings.push(`COLUMN COUNT MISMATCH: lib=${lib.columns.length} raw=${rawCols.length}`);
  }
  if (lib.rows.length !== rawRows.length) {
    findings.push(`ROW COUNT MISMATCH: lib=${lib.rows.length} raw=${rawRows.length}`);
  }
  // 행 기본 필드(ModelSeq/ModelName/StockQty) 통과 여부
  const nRows = Math.min(lib.rows.length, rawRows.length, 10);
  for (let i = 0; i < nRows; i += 1) {
    const r = rawRows[i]; const l = lib.rows[i];
    for (const c of ['ModelSeq', 'ModelName', 'StockQty']) {
      // eslint-disable-next-line eqeqeq
      if (!(l[c] == r[c] || (l[c] == null && r[c] == null))) {
        findings.push(`row[${i}].${c}: raw=${JSON.stringify(r[c])} lib=${JSON.stringify(l[c])}`);
      }
    }
  }
  // 희소 값 조립 검증: raw values(recordsets[2])에서 표본 N개를 뽑아 lib.rows[byRowIdx][col_ColIDX]와 대조
  const rowIdxToArrayIdx = new Map(rawRows.map((r, i) => [r.RowIDX, i]));
  const sampleValues = rawValues.slice(0, 15);
  for (const v of sampleValues) {
    const arrIdx = rowIdxToArrayIdx.get(v.RowIDX);
    if (arrIdx === undefined) { findings.push(`value RowIDX=${v.RowIDX} has no matching rowDef`); continue; }
    const libVal = lib.rows[arrIdx]?.[`col_${v.ColIDX}`];
    // eslint-disable-next-line eqeqeq
    if (!(libVal == v.Qty || (libVal == null && v.Qty == null))) {
      findings.push(`sparse value RowIDX=${v.RowIDX} ColIDX=${v.ColIDX}: raw=${JSON.stringify(v.Qty)} lib=${JSON.stringify(libVal)}`);
    }
  }

  const anomalies = [];
  if (lib.rows.length === 0) anomalies.push('rowCount=0');
  if (lib.columns.length === 0) anomalies.push('columnCount=0 — 열 정의(#DynamicColunmSet)가 비어있음(FDate 8자리 형식 확인 필요)');
  const nonNullModel = lib.rows.some((r) => r.ModelName && String(r.ModelName).trim() !== '');
  if (lib.rows.length > 0 && !nonNullModel) anomalies.push('ModelName 전행 공백 — 퇴화 컬럼 의심');

  return {
    target: label, key, libRowCount: lib.rows.length, libColCount: lib.columns.length,
    rawRowCount: rawRows.length, rawColCount: rawCols.length, libSec, rawSec,
    webLayerFidelity: findings.length === 0 ? 'MATCH' : 'MISMATCH', findings, anomalies,
    columns: lib.columns.slice(0, 8), sampleRows: lib.rows.slice(0, 5),
  };
}

async function main() {
  const pool = await getPool();
  const results = { generatedAt: new Date().toISOString(), targets: [] };
  try {
    const cpKeys = [
      { bizUnit: 1, specSeq: 2002055, specSerl: 281, orderInfoSeq: 1585 },
      { bizUnit: 1, specSeq: 2002055, specSerl: 450, orderInfoSeq: 1585 },
      { bizUnit: 1, specSeq: 2002055, specSerl: 304, orderInfoSeq: 1585 },
    ];
    const clampKeys = [
      { bizUnit: 7, specSeq: 2002230, specSerl: 2, orderInfoSeq: 1752 },
      { bizUnit: 7, specSeq: 2002100, specSerl: 183, orderInfoSeq: 236 },
      { bizUnit: 7, specSeq: 2002230, specSerl: 33, orderInfoSeq: 1027 },
    ];
    const generalKeys = [
      { bizUnit: 2, specSeq: 2002225, specSerl: 40, orderInfoSeq: 449 },
      { bizUnit: 2, specSeq: 2002228, specSerl: 53, orderInfoSeq: 1600 },
      { bizUnit: 2, specSeq: 2002228, specSerl: 18, orderInfoSeq: 1599 },
    ];
    // BizUnit/SpecSeq 조합 중 Evdm_TPDSpecOrderInfo.ItemSeq<>0(실 품목 연결)인 건은 전사 단 1조합
    // (BizUnit=5/SpecSeq=2002028, 99개 ItemSeq/307행) — 동적 탐색 결과, 다른 조합은 전부 0행(구조상 정상).
    // FDate만 바꿔가며 3키 구성(피벗 열 정의만 FDate 영향, 행 정의는 BizUnit/SpecSeq/ItemSeq에만 의존).
    const orderResultKeys = [
      { bizUnit: 5, specSeq: 2002028, fDate: '20250301' }, // TargetDvDate 실측값
      { bizUnit: 5, specSeq: 2002028, fDate: '20250901' }, // DvDate 실측값
      { bizUnit: 5, specSeq: 2002028, fDate: '20260728' }, // 오늘(조회 시점)
    ];

    for (const key of cpKeys) {
      console.error(`[CP] key=${JSON.stringify(key)} 실행 중...`);
      results.targets.push(await runPbomTarget(pool, 'cp', key, 'CP'));
    }
    for (const key of clampKeys) {
      console.error(`[clamp] key=${JSON.stringify(key)} 실행 중...`);
      results.targets.push(await runPbomTarget(pool, 'clamp', key, 'clamp'));
    }
    for (const key of generalKeys) {
      console.error(`[general] key=${JSON.stringify(key)} 실행 중...`);
      results.targets.push(await runPbomTarget(pool, 'general', key, 'general'));
    }
    for (const key of orderResultKeys) {
      console.error(`[order-result] key=${JSON.stringify(key)} 실행 중...`);
      results.targets.push(await runOrderResultTarget(pool, key, 'order-result'));
    }

    console.log(JSON.stringify(results, null, 2));
  } finally {
    await pool.close();
  }
}

main().catch((e) => { console.error('FATAL:', e); process.exit(1); });
