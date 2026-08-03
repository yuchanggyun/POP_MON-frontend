// legacy_782.csv → 초안 로케이션 마스터 CSV. 방안 §2.2(①②④ 변환, ③더미 배제).
// 실행: node scripts/wms/convert-legacy.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLegacyLocation, buildLocationCode } from '../../lib/wmsCodes.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const src = readFileSync(resolve(here, 'out/legacy_782.csv'), 'utf8').split('\n').slice(1);
const stats = { HYPHEN: 0, PLAIN: 0, B01M: 0, DUMMY: 0, UNPARSED: 0 };
const codes = new Map(); // LocationCode → {zone,rack,cell,levelNo}
const unparsed = [];
for (const line of src) {
  const t = line.trim();
  if (!t) continue;
  const i = t.indexOf(',');
  const itemSeq = t.slice(0, i);
  const loc = t.slice(i + 1).replace(/^﻿/, '').trim();
  const p = parseLegacyLocation(loc);
  stats[p.group]++;
  if (p.group === 'DUMMY') continue;                    // 실사 재부여 대상 — 초안 생성 안 함
  if (p.group === 'UNPARSED') { unparsed.push(`${itemSeq},${loc}`); continue; }
  const code = buildLocationCode(782, p);
  if (!codes.has(code)) codes.set(code, p);
}
const outRows = ['LocationCode,Zone,Rack,Cell,LevelNo'];
for (const [code, p] of [...codes.entries()].sort()) {
  outRows.push(`${code},${p.zone},${p.rack},${p.cell},${p.levelNo}`);
}
writeFileSync(resolve(here, 'out/draft_locations_782.csv'), outRows.join('\n'), 'utf8');
writeFileSync(resolve(here, 'out/unparsed_782.csv'), ['ItemSeq,Location', ...unparsed].join('\n'), 'utf8');
console.log('변환 통계:', stats, '| 초안 로케이션 수:', codes.size, '| 수작업:', unparsed.length);
