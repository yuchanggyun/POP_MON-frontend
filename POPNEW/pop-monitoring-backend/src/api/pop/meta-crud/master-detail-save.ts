import { BadRequestException } from '@nestjs/common';
import {
  runPipeline,
  PipelineResult,
  WriteChainRunner,
} from './meta-crud.pipeline';
import { MetaCrudRegistry } from './meta-crud.types';

type Row = Record<string, unknown>;

/** 모호부모 거부 문구 — 화면별 도메인 명사가 다르므로 주입(추출 전 문구 보존). */
export interface AmbiguousParentMessages {
  /** 기존 부모 선택 + 신규(A) 동시 → 디테일이 새 부모로 오귀속 */
  aWithSelected: string;
  /** 신규(A) 2개 이상 → 부모 특정 불가 */
  multipleA: string;
  /** 신규(A)+삭제(D) 혼재 → 흐름 모호 */
  aWithDelete: string;
  /** (선택) 마스터 D + 디테일 동시 — 계단삭제가 디테일을 지우는 화면(4/5)만 지정 */
  deleteWithDetail?: string;
}

/**
 * 디테일 저장 시 부모키가 모호한 마스터 조합을 선제 거부(화면3/4/5 공통).
 * 디테일 0행이면 부모 특정이 불요하므로 무동작.
 */
export function assertUnambiguousParent(p: {
  master: readonly { WorkingTag: string }[];
  detailCount: number;
  selectedParentSeq: number;
  messages: AmbiguousParentMessages;
}): void {
  if (p.detailCount === 0) return;
  const aCount = p.master.filter((r) => r.WorkingTag === 'A').length;
  const hasDelete = p.master.some((r) => r.WorkingTag === 'D');
  if (p.selectedParentSeq > 0 && aCount > 0)
    throw new BadRequestException(p.messages.aWithSelected);
  if (aCount > 1) throw new BadRequestException(p.messages.multipleA);
  if (aCount > 0 && hasDelete)
    throw new BadRequestException(p.messages.aWithDelete);
  if (hasDelete && p.messages.deleteWithDetail)
    throw new BadRequestException(p.messages.deleteWithDetail);
}

/**
 * A/U 마스터-디테일 저장: 기존 부모키 시드 + 선언형 파이프라인 실행.
 * 마스터 A면 파이프라인이 채번키를 export하고, selectedParentSeq>0(기존 부모)면 시드가 그 자리를 채운다.
 * 화면별 잔존 정책(화면3 디테일 선삭제 고아가드 / 화면4 saveSub reconcile)은 호출 서비스가 유지한다.
 */
export async function runMasterDetailSave(p: {
  executor: WriteChainRunner;
  reg: MetaCrudRegistry;
  master: readonly Row[];
  detail: readonly Row[];
  selectedParentSeq: number;
  parentKeyField: string;
  userSeq: number;
  /** 부모 채번 체인키(기본 'saveMaster') */
  parentChainKey?: string;
}): Promise<PipelineResult> {
  const chainKey = p.parentChainKey ?? 'saveMaster';
  const seedKeyBag =
    p.selectedParentSeq > 0
      ? { [chainKey]: { scalar: { [p.parentKeyField]: p.selectedParentSeq } } }
      : {};
  return runPipeline(
    p.executor,
    p.reg,
    { master: p.master as Row[], detail: p.detail as Row[] },
    p.userSeq,
    seedKeyBag,
  );
}
