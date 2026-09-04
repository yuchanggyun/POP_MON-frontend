// /cp-boom-fab — CP 붐 제관 등록 웹. 3단계 순차 위저드(① 품목 → ② 세트 → ③ 호기)로
// P2 API(lib/cpBoomFabApi.mjs handleModels/handleSets/handleWrite, 변경 금지)를 그대로 소비한다.
// 요구사항 정본: .superpowers/sdd/cpw3-task-2-brief.md
// 골격 선례: pages/bom-hub-mgmt/index.js(doWrite 공통 실행기·에러코드 분기·GATE_OFF 감지·요청 시퀀스 토큰).
import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import styles from './CpBoomFab.module.css';
import ModelPane from './ModelPane';
import ItemsPanel from './ItemsPanel';
import SetPanel from './SetPanel';
import SerialsPanel from './SerialsPanel';

/** 응답 코드 → 사용자 안내 문구(브리프 §Interfaces 에러 매핑 표). */
function errorMessage(body) {
  switch (body?.code) {
    case 'GATE_OFF':
      return '쓰기 게이트가 닫혀 있습니다(CP_BOOM_FAB_WRITE_ENABLED) — 조회만 가능합니다.';
    case 'BUSY':
      return '다른 저장이 진행 중입니다. 잠시 후 다시 시도하세요.';
    case 'SP_REJECTED': {
      const msg = Array.isArray(body.rows) ? body.rows.map((r) => r.Result).filter(Boolean).join('\n') : '';
      return `저장 거부:\n${msg || body.message || body.error || body.code}`;
    }
    case 'EXISTS':
      return '이미 세트가 있습니다.';
    case 'NO_SESSION':
      return '로그인이 필요합니다.';
    case 'NO_PGM_PERM':
    case 'READONLY':
      return 'CP 붐 제관 쓰기 권한이 없습니다.';
    case 'ITEMS_MISSING':
    case 'OUT_OF_SCOPE':
    case 'STD_MISMATCH':
    case 'NO_QUERY_ROWS':
      return body.message ?? body.error ?? body.code;
    default:
      return `저장 거부: ${body?.message ?? body?.error ?? body?.code ?? '알 수 없는 오류'}`;
  }
}

export default function CpBoomFabPage() {
  // ── 기종 ────────────────────────────────────────────────────────────────
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsError, setModelsError] = useState(null);
  const [model, setModel] = useState(null); // {MinorSeq, MinorName}
  const [template, setTemplate] = useState(null); // 승계원 {ItemSeq, ItemNo} | null
  const [templateLoading, setTemplateLoading] = useState(false);

  // 파생: MinorName 에서 '-BOOM' 제거 = 완제품 기종명, boomCode = modelName + '-BOOM'(정확일치 필요, N-2)
  const modelName = model ? model.MinorName.replace(/-BOOM$/, '') : '';
  const boomCode = modelName ? `${modelName}-BOOM` : '';

  // ── 세트 ────────────────────────────────────────────────────────────────
  const [set, setSet] = useState(null); // {setM, rows} | null(미조회)
  const [setLoading, setSetLoading] = useState(false);
  const [setError, setSetError] = useState(null);

  // ── 쓰기 게이트 / 공통 ──────────────────────────────────────────────────
  const [writeEnabled, setWriteEnabled] = useState(true); // 사전 조회 API 없음 — 첫 403 GATE_OFF로 감지
  const [busy, setBusy] = useState(false);

  // 단계별 dry-run 결과(preview) — 성공(ok:true,dryRun:true) 후에만 해당 단계 "등록"이 활성화된다.
  const [preview, setPreview] = useState({ items: null, setCreate: null, serials: null });

  // 단계별 세션 로컬 등록 결과 — 이 화면에는 "생성된 품목/호기 목록" GET 이 없어(P2 API 범위 밖),
  // 이번 세션에서 직접 등록한 것만 추적한다(새로고침하면 초기화됨 — 알려진 한계, 보고서 기재).
  const [itemsResult, setItemsResult] = useState(null); // {rows, itemSeqs} | null
  const [createdSerialRows, setCreatedSerialRows] = useState(null); // rows[] | null

  // 요청 시퀀스 토큰(bom-hub-mgmt/index.js:54 정본 패턴) — 기종을 빠르게 바꿀 때 늦게 도착한 이전
  // 컨텍스트 응답이 최신 상태를 덮지 않게 한다.
  const reqSeq = useRef(0);

  // ── 기종 목록 로드(최초 1회) ────────────────────────────────────────────
  useEffect(() => {
    setModelsLoading(true); setModelsError(null);
    fetch('/api/cp-boom-fab/models')
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) setModels(j.models ?? []); else setModelsError(j.error ?? '기종 목록 조회 실패');
      })
      .catch(() => setModelsError('기종 목록 조회 실패'))
      .finally(() => setModelsLoading(false));
  }, []);

  // ── 세트 로드 ───────────────────────────────────────────────────────────
  const loadSet = (modelSeq, seq) => {
    setSetLoading(true); setSetError(null);
    fetch(`/api/cp-boom-fab/sets?modelSeq=${modelSeq}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return; // 뒤늦은 이전 응답 폐기
        if (j.ok) setSet({ setM: j.setM, rows: j.rows ?? [] }); else setSetError(j.error ?? '세트 조회 실패');
      })
      .catch(() => { if (seq === reqSeq.current) setSetError('세트 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setSetLoading(false); });
  };
  const reloadSet = () => {
    if (!model) return;
    loadSet(model.MinorSeq, ++reqSeq.current);
  };

  // ── 기종 선택 시: 승계원 조회 + 세트 조회 + 단계별 세션 상태 초기화 ──────
  const onSelectModel = (m) => {
    const seq = ++reqSeq.current; // 새 컨텍스트 — 이전 진행 중이던 template/set 요청 전부 무효화
    setModel(m);
    setPreview({ items: null, setCreate: null, serials: null });
    setItemsResult(null);
    setCreatedSerialRows(null);
    setSet(null); setSetError(null);
    setTemplate(null);

    if (!m) return;
    const mn = m.MinorName.replace(/-BOOM$/, '');
    setTemplateLoading(true);
    fetch(`/api/cp-boom-fab/models?model=${encodeURIComponent(mn)}`)
      .then((r) => r.json())
      .then((j) => { if (seq === reqSeq.current && j.ok) setTemplate(j.template ?? null); })
      .finally(() => { if (seq === reqSeq.current) setTemplateLoading(false); });

    loadSet(m.MinorSeq, seq);
  };

  // ── 쓰기 공통 실행기 — bom-hub-mgmt doWrite 관행: 실패 코드별 안내(alert), 응답 본문 반환 ──
  async function doWrite(action, payload, { dryRun = false } = {}) {
    setBusy(true);
    try {
      const res = await fetch('/api/cp-boom-fab/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload, dryRun }),
      });
      const body = await res.json();
      if (!body.ok) {
        if (body.code === 'GATE_OFF') setWriteEnabled(false);
        alert(errorMessage(body));
      }
      return body;
    } catch {
      alert('쓰기 요청 실패 (네트워크/서버)');
      return { ok: false, code: 'NETWORK', message: '쓰기 요청 실패 (네트워크/서버)' };
    } finally {
      setBusy(false);
    }
  }

  // ── ① 품목 ──────────────────────────────────────────────────────────────
  const onPreviewItems = async () => {
    if (!boomCode || !modelName) return;
    const body = await doWrite('items', { boomCode, modelName }, { dryRun: true });
    setPreview((p) => ({ ...p, items: body }));
  };
  const onRegisterItems = async () => {
    if (!boomCode || !modelName) return;
    const body = await doWrite('items', { boomCode, modelName }, { dryRun: false });
    if (body.ok) {
      const rows = body.rows ?? [];
      const itemSeqs = rows.map((r) => r.ItemSeq).filter((v) => Number.isInteger(v));
      setItemsResult({ rows, itemSeqs });
      setPreview((p) => ({ ...p, items: null }));
    }
  };
  const onRollbackItems = async () => {
    const itemSeqs = itemsResult?.itemSeqs ?? [];
    if (itemSeqs.length === 0) return;
    const body = await doWrite('rollbackItems', { itemSeqs }, {});
    if (body.ok) setItemsResult(null);
  };

  // ── ② 세트 ──────────────────────────────────────────────────────────────
  const onPreviewSetCreate = async (stdMap) => {
    if (!model || !stdMap) return;
    const body = await doWrite('setCreate', { modelSeq: model.MinorSeq, boomCode, modelName, stdMap }, { dryRun: true });
    setPreview((p) => ({ ...p, setCreate: body }));
  };
  const onRegisterSetCreate = async (stdMap) => {
    if (!model || !stdMap) return;
    const body = await doWrite('setCreate', { modelSeq: model.MinorSeq, boomCode, modelName, stdMap }, { dryRun: false });
    if (body.ok) {
      setPreview((p) => ({ ...p, setCreate: null }));
      reloadSet();
    }
  };
  const onSetDelete = async () => {
    if (!set?.setM) return;
    const body = await doWrite('setDelete', { seq: set.setM.Seq }, {});
    if (body.ok) {
      setPreview((p) => ({ ...p, setCreate: null }));
      reloadSet();
    }
  };

  // ── ③ 호기 ──────────────────────────────────────────────────────────────
  const onPreviewSerials = async (serialFrom, serialTo) => {
    if (!set?.setM) return;
    const body = await doWrite('serials', { seq: set.setM.Seq, serialFrom, serialTo }, { dryRun: true });
    setPreview((p) => ({ ...p, serials: body }));
  };
  const onRegisterSerials = async (serialFrom, serialTo) => {
    if (!set?.setM) return;
    const body = await doWrite('serials', { seq: set.setM.Seq, serialFrom, serialTo }, { dryRun: false });
    if (body.ok) {
      setCreatedSerialRows(body.rows ?? []);
      setPreview((p) => ({ ...p, serials: null }));
    }
  };
  const onSerialsDelete = async (itemSeqs) => {
    if (!itemSeqs || itemSeqs.length === 0) return;
    const body = await doWrite('serialsDelete', { itemSeqs }, {});
    if (body.ok) setCreatedSerialRows(null);
  };

  // ── 순차 활성 게이트 ────────────────────────────────────────────────────
  // 품목: 이번 세션에서 직접 등록했거나(itemsResult), 세트가 이미 존재(=사전 조건인 품목도 존재)하면 완료.
  // ⚠ 이 화면 API 범위(P2)엔 "품목 존재 여부"를 직접 조회하는 GET 이 없다 — 세트 없이 품목만 먼저
  //   등록된 상태를 새로고침 후 재방문하면 "미등록"으로 보일 수 있다(알려진 한계, 보고서 §우려 기재).
  const itemsDone = !!itemsResult || (set?.rows?.length ?? 0) > 0;
  const setDone = !!set?.setM;

  return (
    <>
      <Head><title>CP 붐 제관 등록</title></Head>
      <div className={styles.shell}>
        <div className={styles.pageHeader}>
          <div className={styles.pageHeaderLeft}>
            <h1 className={styles.pageTitle}>CP 붐 제관 등록<span className={styles.pageSubtitle}>품목·세트·호기</span></h1>
            <div className={styles.pageBreadcrumb}>
              {model ? <>기종 <b>{model.MinorName}</b></> : '기종을 선택하세요'}
            </div>
          </div>
          <div className={styles.pageHeaderRight}>
            <span className={writeEnabled ? styles.gateOn : styles.gateOff}>
              {writeEnabled ? '쓰기 가능' : '조회 전용'}
            </span>
          </div>
        </div>

        {!writeEnabled && (
          <div className={styles.gateBanner}>
            쓰기 게이트가 닫혀 있습니다(CP_BOOM_FAB_WRITE_ENABLED) — 조회만 가능합니다.
          </div>
        )}

        <ModelPane
          models={models} loading={modelsLoading} error={modelsError}
          model={model} onSelect={onSelectModel}
          modelName={modelName} boomCode={boomCode}
          template={template} templateLoading={templateLoading}
        />

        <div className={styles.stepsLayout}>
          <ItemsPanel
            locked={!model} done={itemsDone}
            boomCode={boomCode} modelName={modelName}
            preview={preview.items} onPreview={onPreviewItems} onRegister={onRegisterItems} onRollback={onRollbackItems}
            registeredRows={itemsResult?.rows} writeEnabled={writeEnabled} busy={busy}
          />
          <SetPanel
            locked={!model || !itemsDone} modelSeq={model?.MinorSeq}
            set={set} setLoading={setLoading} setError={setError}
            preview={preview.setCreate} onPreview={onPreviewSetCreate} onRegister={onRegisterSetCreate} onDelete={onSetDelete}
            writeEnabled={writeEnabled} busy={busy}
          />
          <SerialsPanel
            locked={!model || !setDone} set={set}
            preview={preview.serials} onPreview={onPreviewSerials} onRegister={onRegisterSerials} onDelete={onSerialsDelete}
            createdRows={createdSerialRows} writeEnabled={writeEnabled} busy={busy}
          />
        </div>
      </div>
    </>
  );
}
