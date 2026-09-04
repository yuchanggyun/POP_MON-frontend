// frontend/lib/cpBoomFabLedger.mjs — CP 붐 제관 웹 P2 쓰기 실행 원장(jsonl append).
// 정본: .superpowers/sdd/cpw2-task-4-brief.md §Interfaces(cpBoomFabLedger.mjs).
//
// 다른 쓰기 도메인(BOMHub 관리 등)에는 이런 jsonl 원장 관행이 없다(cpw-p2-research-frontend.md §7 —
// 감사 흔적은 console.warn/error뿐). CP 붐 제관은 신규(사본 아님) 삭제 SP(EVDM_SPDProcItemAutoCreateDelete_WEB)를
// 포함하고 리허설·수동 운영 실행 빈도가 높아, 파일 기반 감사 로그를 별도로 둔다.
//
// 기본 디렉터리: process.env.CP_BOOM_FAB_LEDGER_DIR ?? './runs/cp-boom-fab' (frontend/.gitignore의 `runs/`로 커밋 제외).
import fs from 'node:fs';
import path from 'node:path';

function timestampForFilename(d = new Date()) {
  return d.toISOString().replace(/[:.]/g, '-');
}

/**
 * 원장 파일을 연다(없으면 디렉터리까지 생성) — 파일명 `ledger_cp-boom-fab_<target>_<stamp>.jsonl`.
 * 여는 즉시 `{event:'open', target, db, ts}` 1행을 기록한다.
 * @param {string|null|undefined} dir - 생략(null/undefined) 시 CP_BOOM_FAB_LEDGER_DIR 또는 './runs/cp-boom-fab'
 * @param {string} target - 대상 식별자(예: 'CP56CXN-BOOM' 붐 기종 코드, 또는 호출 컨텍스트 라벨)
 * @param {string} dbIdent - 접속 DB 식별자(예: 'ERP-DB-MAIN/EVDM' — provenance 표기와 동일 관행)
 * @returns {{path:string, record:(stage:string, rows:object[], extra?:object)=>void, note:(obj:object)=>void}}
 */
export function openLedger(dir, target, dbIdent) {
  const baseDir = dir ?? process.env.CP_BOOM_FAB_LEDGER_DIR ?? './runs/cp-boom-fab';
  fs.mkdirSync(baseDir, { recursive: true });
  const filePath = path.join(baseDir, `ledger_cp-boom-fab_${target}_${timestampForFilename()}.jsonl`);

  function append(obj) {
    fs.appendFileSync(filePath, `${JSON.stringify(obj)}\n`);
  }

  append({ event: 'open', target, db: dbIdent, ts: new Date().toISOString() });

  return {
    path: filePath,
    /** 성공(커밋) 스텝 1건 기록 — execCpBoomChain의 opts.ledger.record(action, lastRows) 계약. */
    record(stage, rows, extra = {}) {
      append({ event: 'save', stage, rows, ts: new Date().toISOString(), ...extra });
    },
    /** 실패·dryRun·기타 비확정 이벤트 기록 — execCpBoomChain의 opts.ledger.note({stage,dryRun,code,...}) 계약. */
    note(obj) {
      append({ event: 'note', ts: new Date().toISOString(), ...obj });
    },
  };
}

/**
 * 원장 파일을 관용적으로 파싱한다 — 손상되거나 잘린 행이 있어도 나머지 행은 그대로 반환하고,
 * 파싱 실패 행은 `{parseError:true, raw}`로 남긴다(전체 실패시키지 않음).
 * @param {string} filePath - openLedger(...).path
 * @returns {object[]}
 */
export function readLedger(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return { parseError: true, raw: line };
      }
    });
}
