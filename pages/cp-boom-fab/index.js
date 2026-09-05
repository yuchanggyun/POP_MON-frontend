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
import { withPreviewKey } from '../../lib/cpBoomFabPreview.mjs';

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
    case 'ROLLBACK_FAILED':
      // 리뷰 I-2: 이 화면의 삭제 SP는 가드 검사 전에 자기삭제 3테이블을 먼저 지운다(EVDM_SPDProcItemAutoCreateDelete_WEB).
      // "저장 거부"(=아무 일도 안 일어났다)로 읽히면 정반대다 — 잔재가 남았을 수 있음을 명시한다.
      return '저장이 중단됐으나 일부 변경이 남아 있을 수 있습니다(롤백 실패) — 반드시 데이터를 확인하세요.';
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
  const [templateError, setTemplateError] = useState(null); // I-4: 조회 실패를 "없음"과 구분

  // 파생: MinorName 에서 '-BOOM' 제거 = 완제품 기종명, boomCode = modelName + '-BOOM'(정확일치 필요, N-2)
  const modelName = model ? model.MinorName.replace(/-BOOM$/, '') : '';
  const boomCode = modelName ? `${modelName}-BOOM` : '';

  // ── 세트 ────────────────────────────────────────────────────────────────
  const [set, setSet] = useState(null); // {setM, rows} | null(미조회)
  const [setLoading, setSetLoading] = useState(false);
  const [setError, setSetError] = useState(null);

  // ── 쓰기 게이트 / 공통 ──────────────────────────────────────────────────
  const [writeEnabled, setWriteEnabled] = useState(true); // 사전 조회 API 없음 — 첫 403 GATE_OFF로 감지
  // [디자인 리뷰 M-7] 뱃지는 첫 쓰기 응답 전까지 "미확인" — writeEnabled(버튼 활성)와 분리한다. null 초기값을
  // writeEnabled 에 그대로 쓰면 dry-run 버튼까지 잠겨 게이트를 확인할 길이 없어진다.
  const [gateState, setGateState] = useState('unknown'); // 'unknown' | 'on' | 'off'
  const [busy, setBusy] = useState(false);
  // [디자인 리뷰 C-3] 마지막 쓰기 실패를 alert() 대신 화면에 상주시킨다 — ROLLBACK_FAILED(잔재 가능)는
  // 확인 버튼 한 번에 사라지면 안 되는 정보다. 성공 응답이 오면 지운다. {code, text, at}
  const [writeFault, setWriteFault] = useState(null);
  // [round2 C-1new] 배너는 문서 상단에 있어 1열(페이지 스크롤) 모드에서 ③ 실패 시 뷰포트 밖에 떴다 —
  // 새 실패가 들어오면 시야로 끌어온다(CSS 는 sticky 로 스크롤 중에도 상단에 남긴다).
  const faultRef = useRef(null);
  useEffect(() => {
    if (writeFault) faultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [writeFault]);

  // 단계별 dry-run 결과(preview) — 성공(ok:true,dryRun:true) 후에만 해당 단계 "등록"이 활성화된다.
  const [preview, setPreview] = useState({ items: null, setCreate: null, serials: null });

  // 단계별 세션 로컬 등록 결과 — 이 화면에는 "생성된 품목/호기 목록" GET 이 없어(P2 API 범위 밖),
  // 이번 세션에서 직접 등록한 것만 추적한다(새로고침하면 초기화됨 — 알려진 한계, 보고서 기재).
  const [itemsResult, setItemsResult] = useState(null); // {rows, itemSeqs} | null
  const [createdSerialRows, setCreatedSerialRows] = useState(null); // rows[] | null

  // 요청 시퀀스 토큰(bom-hub-mgmt/index.js:54 정본 패턴) — 기종을 빠르게 바꿀 때 늦게 도착한 이전
  // 컨텍스트 응답이 최신 상태를 덮지 않게 한다.
  const reqSeq = useRef(0);

  // C-2(리뷰) — modelRef 는 렌더마다 동기 갱신되는 "지금" 기종. doWrite 는 await 로 서버 응답을
  // 기다리는 동안 사용자가 드롭다운으로 다른 기종을 선택할 수 있다(쓰기 버튼은 busy 로 막히지만
  // ModelPane select 는 그렇지 않았다 — 아래 ModelPane busy 전달과 짝). reqSeq 토큰만으로는 막지
  // 못한다: reloadSet() 이 그 응답 처리 중에 새 토큰을 발급하면 "가장 최신 토큰"이 되어 버려
  // 화면에 이미 전환된 새 기종 위에 이전 기종의 결과가 덮어써진다(bom-hub-mgmt/index.js:272-295 와
  // 동일 결함 클래스 — 그 선례의 해법인 Ref 대조를 그대로 이식한다).
  const modelRef = useRef(model);
  modelRef.current = model;
  /** 응답을 적용해도 되는지 — 요청을 보낼 때의(클로저) 기종과 "지금" 화면의 기종이 같아야 한다. */
  const sameModel = (requestModel) => modelRef.current?.MinorSeq === requestModel?.MinorSeq;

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
    // C-2 방어 2/2(선례 bom-hub-mgmt/index.js:278-289 동형) — 호출측이 이미 sameModel()로 확인했더라도,
    // reloadSet 자신도 "지금" 기종과 자기 closure 의 기종을 대조한다. 그 사이 다른 기종으로 넘어갔다면
    // 재조회 자체를 건너뛴다(재조회하면 그 응답이 새 reqSeq 토큰의 "최신"이 되어 다른 방어를 무력화한다).
    if (modelRef.current?.MinorSeq !== model.MinorSeq) return;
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
    setTemplateError(null);

    if (!m) return;
    const mn = m.MinorName.replace(/-BOOM$/, '');
    setTemplateLoading(true);
    fetch(`/api/cp-boom-fab/models?model=${encodeURIComponent(mn)}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok) setTemplate(j.template ?? null);
        else setTemplateError(j.error ?? '승계원 조회 실패');
      })
      // I-4(리뷰) — 이 fetch 에 .catch 가 없어 네트워크/파싱 실패가 unhandled rejection 으로 새고,
      // 화면은 template===null 인 채 "없음"을 표시했다. "미조회"(승계원이 실제로 없음)와
      // "조회 실패"가 구분되지 않으면, 승계원 표시(P2 최종리뷰 §A 미이행 항목)를 검증하는 사람이
      // "없음"을 사실로 오기록한다. 실패는 실패로 보여준다.
      .catch(() => { if (seq === reqSeq.current) setTemplateError('승계원 조회 실패'); })
      .finally(() => { if (seq === reqSeq.current) setTemplateLoading(false); });

    loadSet(m.MinorSeq, seq);

    // [2026-09-05 canary 실사고] 품목 등록 상태를 서버에서 복원 — 새로고침하면 itemsResult 가 날아가
    // "미등록"으로 보이고 2단계가 잠겼다(세트는 loadSet 으로 복원되는데 품목만 세션 로컬이었다).
    // 이미 등록된 CPPOP-{boomCode}-* 가 있으면 등록 완료 상태로 되살린다. 가드는 위 fetch 들과 동일(seq 토큰).
    const bc = `${mn}-BOOM`;
    fetch(`/api/cp-boom-fab/items?boomCode=${encodeURIComponent(bc)}`)
      .then((r) => r.json())
      .then((j) => {
        if (seq !== reqSeq.current) return;
        if (j.ok && Array.isArray(j.rows) && j.rows.length > 0) {
          const itemSeqs = j.rows.map((r) => r.ItemSeq).filter((v) => Number.isInteger(v));
          setItemsResult({ rows: j.rows, itemSeqs, restored: true });
        }
      })
      .catch(() => { /* 복원 실패는 "미등록"으로 남는다 — 등록 시도 시 SP 가 중복을 거부하므로 안전 */ });
  };

  // ── 쓰기 공통 실행기 — bom-hub-mgmt doWrite 관행(실패 코드별 안내)에서 alert 만 상주 배너로 바꿈, 응답 본문 반환 ──
  async function doWrite(action, payload, { dryRun = false } = {}) {
    setBusy(true);
    try {
      const res = await fetch('/api/cp-boom-fab/write', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload, dryRun }),
      });
      const body = await res.json();
      if (!body.ok) {
        if (body.code === 'GATE_OFF') { setWriteEnabled(false); setGateState('off'); }
        else setGateState('on'); // 게이트를 통과한 뒤의 거부 — 게이트 자체는 열려 있음이 확인됨
        setWriteFault({ code: body.code, text: errorMessage(body), at: new Date().toLocaleTimeString('ko-KR') });
      } else {
        setGateState('on');
        setWriteFault(null);
      }
      return body;
    } catch {
      setWriteFault({ code: 'NETWORK', text: '쓰기 요청 실패 (네트워크/서버)', at: new Date().toLocaleTimeString('ko-KR') });
      return { ok: false, code: 'NETWORK', message: '쓰기 요청 실패 (네트워크/서버)' };
    } finally {
      setBusy(false);
    }
  }

  // ── ① 품목 ──────────────────────────────────────────────────────────────
  const onPreviewItems = async () => {
    if (!boomCode || !modelName) return;
    const requestModel = model; // C-2 — 요청 시점 기종(클로저). 응답 적용 전 modelRef.current 와 대조.
    const payload = { boomCode, modelName, modelSeq: model.MinorSeq };
    const body = await doWrite('items', payload, { dryRun: true });
    if (!sameModel(requestModel)) return; // 응답 도착 시점에 다른 기종으로 전환됨 — 폐기
    setPreview((p) => ({ ...p, items: withPreviewKey(body, 'items', payload) })); // C-1 — 검증한 입력 서명을 함께 저장
  };
  const onRegisterItems = async () => {
    if (!boomCode || !modelName) return;
    const requestModel = model;
    const body = await doWrite('items', { boomCode, modelName, modelSeq: model.MinorSeq }, { dryRun: false });
    if (!sameModel(requestModel)) return; // C-2 — A 기종의 등록 결과가 B 화면에 표시되는 것을 차단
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
    const requestModel = model;
    const body = await doWrite('rollbackItems', { itemSeqs }, {});
    if (!sameModel(requestModel)) return;
    if (body.ok) setItemsResult(null);
  };

  // ── ② 세트 ──────────────────────────────────────────────────────────────
  const onPreviewSetCreate = async (stdMap) => {
    if (!model || !stdMap) return;
    const requestModel = model;
    const payload = { modelSeq: model.MinorSeq, boomCode, modelName, stdMap };
    const body = await doWrite('setCreate', payload, { dryRun: true });
    if (!sameModel(requestModel)) return;
    setPreview((p) => ({ ...p, setCreate: withPreviewKey(body, 'setCreate', payload) }));
  };
  const onRegisterSetCreate = async (stdMap) => {
    if (!model || !stdMap) return;
    const requestModel = model;
    const body = await doWrite('setCreate', { modelSeq: model.MinorSeq, boomCode, modelName, stdMap }, { dryRun: false });
    if (!sameModel(requestModel)) return;
    if (body.ok) {
      setPreview((p) => ({ ...p, setCreate: null }));
      reloadSet();
    }
  };
  const onSetDelete = async () => {
    if (!set?.setM) return;
    const requestModel = model;
    const body = await doWrite('setDelete', { seq: set.setM.Seq }, {});
    if (!sameModel(requestModel)) return;
    if (body.ok) {
      // C-1b — 세트가 삭제되면 그 세트에 대해 통과했던 호기 미리보기(preview.serials)도 함께 죽는다.
      // 재생성되는 세트는 새 Seq 를 받으므로 previewKey(입력 서명에 seq 포함) 대조만으로도 자동
      // 무효화되지만, "세트가 없어졌다"는 사실 자체로도 명시적으로 지워 둔다(방어 중복).
      setPreview((p) => ({ ...p, setCreate: null, serials: null }));
      reloadSet();
    }
  };

  // ── ③ 호기 ──────────────────────────────────────────────────────────────
  const onPreviewSerials = async (serialFrom, serialTo) => {
    if (!set?.setM) return;
    const requestModel = model;
    const payload = { seq: set.setM.Seq, serialFrom, serialTo };
    const body = await doWrite('serials', payload, { dryRun: true });
    if (!sameModel(requestModel)) return;
    setPreview((p) => ({ ...p, serials: withPreviewKey(body, 'serials', payload) }));
  };
  const onRegisterSerials = async (serialFrom, serialTo) => {
    if (!set?.setM) return;
    const requestModel = model;
    const body = await doWrite('serials', { seq: set.setM.Seq, serialFrom, serialTo }, { dryRun: false });
    if (!sameModel(requestModel)) return;
    if (body.ok) {
      setCreatedSerialRows(body.rows ?? []);
      setPreview((p) => ({ ...p, serials: null }));
    }
  };
  const onSerialsDelete = async (itemSeqs) => {
    if (!itemSeqs || itemSeqs.length === 0) return;
    const requestModel = model;
    const body = await doWrite('serialsDelete', { itemSeqs }, {});
    if (!sameModel(requestModel)) return;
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
            <span className={gateState === 'on' ? styles.gateOn : (gateState === 'off' ? styles.gateOff : styles.gateUnknown)}
              title="첫 쓰기(미리보기 포함) 응답으로 확정됩니다">
              {gateState === 'on' ? '쓰기 가능' : (gateState === 'off' ? '조회 전용' : '쓰기 상태 미확인')}
            </span>
          </div>
        </div>

        {!writeEnabled && (
          <div className={styles.gateBanner}>
            쓰기 게이트가 닫혀 있습니다(CP_BOOM_FAB_WRITE_ENABLED) — 조회만 가능합니다.
          </div>
        )}
        {writeFault && (
          <div ref={faultRef} className={writeFault.code === 'ROLLBACK_FAILED' ? styles.faultBannerSevere : styles.faultBanner} role="alert">
            <span className={styles.faultTime}>{writeFault.at}</span>
            <pre className={styles.faultText}>{writeFault.text}</pre>
            <button type="button" className={styles.toolBtn} onClick={() => setWriteFault(null)}>닫기</button>
          </div>
        )}

        <ModelPane
          models={models} loading={modelsLoading} error={modelsError}
          model={model} onSelect={onSelectModel} busy={busy}
          modelName={modelName}
          template={template} templateLoading={templateLoading} templateError={templateError}
        />

        {/* I-1(리뷰) — 각 패널에 key={기종} 을 줘 기종이 바뀌면 통째로 리마운트한다. 패널 로컬 state
            (confirmRollback/confirmDelete 인라인 2단 확인, 원장 텍스트/stdMap, 호기 From/To 입력)가
            기종을 넘어 살아남으면 "정말 삭제?"를 연 채 기종을 바꿨을 때 새 기종의 대상을 지우는
            버튼이 그대로 남는다. 리마운트가 가장 단순하고 확실한 초기화다.
            ⚠ key 는 패널마다 고유해야 한다 — 세 형제가 같은 key(`MinorSeq`)를 쓰면 React 가 기종 변경 시
            옛 요소를 지우지 못해 "잠긴 ①·② 패널"이 DOM 에 한 벌 더 남는다(2026-09-05 .193 실증). */}
        <div className={styles.stepsLayout}>
          <ItemsPanel
            key={`items-${model?.MinorSeq ?? 'none'}`}
            locked={!model} done={itemsDone}
            boomCode={boomCode} modelName={modelName} modelSeq={model?.MinorSeq}
            preview={preview.items} onPreview={onPreviewItems} onRegister={onRegisterItems} onRollback={onRollbackItems}
            registeredRows={itemsResult?.rows} writeEnabled={writeEnabled} busy={busy}
          />
          <SetPanel
            key={`set-${model?.MinorSeq ?? 'none'}`}
            locked={!model || !itemsDone} modelSeq={model?.MinorSeq}
            boomCode={boomCode} modelName={modelName}
            set={set} setLoading={setLoading} setError={setError}
            preview={preview.setCreate} onPreview={onPreviewSetCreate} onRegister={onRegisterSetCreate} onDelete={onSetDelete}
            writeEnabled={writeEnabled} busy={busy}
          />
          <SerialsPanel
            key={`serials-${model?.MinorSeq ?? 'none'}`}
            locked={!model || !setDone} set={set}
            preview={preview.serials} onPreview={onPreviewSerials} onRegister={onRegisterSerials} onDelete={onSerialsDelete}
            createdRows={createdSerialRows} writeEnabled={writeEnabled} busy={busy}
          />
        </div>
      </div>
    </>
  );
}
