import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PopVirtWorkEntryProcRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { Row } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.repository';
import { VirtWorkSaveDto } from 'src/api/at/pop-virt-work-entry/dto/request/write.dto';
import type { VendorContext } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { OutsrcContext } from 'src/common/auth/outsrc-session.decorator';
import { OutsrcRepository } from './outsrc.repository';
import type { StatusRow } from './outsrc.repository';
import { resolveOutsrcProfile, slotEmpSeqs } from './outsrc.profiles';
import {
  OutsrcVirtOrdersQueryDto,
  OutsrcVirtProcsQueryDto,
  OutsrcVirtWorkersQueryDto,
} from './dto/outsrc-query.dto';
import {
  OutsrcWorkSaveDto,
  OutsrcWorkerSaveDto,
} from './dto/outsrc-write.dto';

/** CP 사업부. 외주 페이지는 CP 붐제관 전용이므로 서버가 고정한다 — 요청에서 받지 않는다. */
const CP_FACT_UNIT = 2;

/**
 * 외주 전용 조회 서비스.
 *
 * 기존 `pop-virt-work-entry` 의 repository 함수를 **재사용**하고, 그 위에
 * 세션 구역(`outsrc.procLocSeq`) 필터를 서버에서 덧씌운다. 기존 파일은 수정하지 않는다.
 */
@Injectable()
export class OutsrcService {
  constructor(
    private readonly virtRepo: PopVirtWorkEntryProcRepository,
    private readonly outsrcRepo: OutsrcRepository,
    private readonly config: ConfigService,
  ) {}

  /**
   * 쓰기 게이트 — **기본값은 차단**이다(D-6 즉시 무력화 수단).
   *
   * DDL 로 컬럼을 넣어도 이 게이트가 닫혀 있으면 외주는 아무것도 쓰지 못한다.
   * 되돌리기가 필요할 때 컬럼을 드롭하는 것보다 이 값을 내리는 편이 빠르고 무손실이다.
   * 조회는 막지 않는다 — 화면이 죽으면 현장이 원인을 알 수 없다.
   */
  private assertWriteEnabled(): void {
    if (this.config.get('OUTSRC_WRITE_ENABLED') !== 'true') {
      throw new ForbiddenException(
        '외주 실적 쓰기가 비활성화되어 있습니다 (OUTSRC_WRITE_ENABLED).',
      );
    }
  }

  /**
   * 가상 작업지시 목록.
   * ⚠ 지시는 **호기 단위**라 업체로 좁혀지지 않는다 — 사업부만 서버가 고정한다.
   */
  async fetchVirtOrders(q: OutsrcVirtOrdersQueryDto): Promise<Row[]> {
    return this.virtRepo.fetchVirtOrders({
      factUnit: CP_FACT_UNIT,
      status: q.status,
      fromDate: q.fromDate,
      toDate: q.toDate,
    });
  }

  /**
   * 지시의 공정 전개행 — **세션 구역만** 돌려준다.
   *
   * 필터 없이 그대로 돌려주면 템플릿 전개 46행 전부(사내 조립 구역 2행 포함)가
   * 외주 화면에 뜬다. 구역은 행마다 있으므로(`VirtPlanProc.ProcLocSeq`) 필터가 한 줄이다.
   */
  async fetchVirtProcs(
    ctx: OutsrcContext,
    q: OutsrcVirtProcsQueryDto,
  ): Promise<Row[]> {
    const rows = await this.virtRepo.fetchVirtProcs(q);
    return rows.filter((r) => Number(r.ProcLocSeq) === ctx.procLocSeq);
  }

  /**
   * 실적행의 투입 작업자.
   * 그 실적행이 세션 구역 소속이 아니면 거부한다 — 타 구역 실적을 열어 보지 못하게.
   */
  async fetchVirtWorkers(
    ctx: OutsrcContext,
    q: OutsrcVirtWorkersQueryDto,
  ): Promise<Row[]> {
    await this.assertWorkInZone(ctx, q.virtWorkSeq);
    return this.virtRepo.fetchVirtWorkers(q);
  }

  /**
   * 붐제관 7구역 전체 진행현황 — 읽기 전용.
   *
   * 「자기 구역 1개」 원칙의 명시적 예외다. 구역 목록은 서버 상수이며 요청에서 받지 않는다.
   * 업체는 남의 구역 **진행 상태**를 볼 수 있지만 그 구역에 쓰지는 못한다(쓰기 경로 미적용).
   */
  async fetchStatus(status?: number): Promise<StatusRow[]> {
    return this.outsrcRepo.fetchStatusRows(status);
  }

  /** 실적행이 세션 구역에 속하는지 확인한다. 아니면 403. */
  async assertWorkInZone(ctx: OutsrcContext, virtWorkSeq: number): Promise<void> {
    const loc = await this.outsrcRepo.findWorkProcLocSeq(virtWorkSeq);
    if (loc === null || loc !== ctx.procLocSeq) {
      throw new ForbiddenException('이 작업구역의 실적이 아닙니다.');
    }
  }

  /**
   * 실적 쓰기.
   *
   * `start` 는 `saveWork` 밖에서 두 가지를 **선행 검사**한다:
   *   ① 같은 공정 두 번 시작 차단 — `saveWork` 의 공정키 검증은 존재 확인뿐이고
   *      중복차단은 `EmpSeq` 만 보므로, 슬롯이 다르면 같은 공정이 두 번 열린다.
   *   ② 슬롯 자동 배정 — 그 구역 대역에서 비어 있는 최소 슬롯. 다 차면 400.
   *      `saveWork` 의 중복차단 2블록이 그대로 **슬롯 잠금** 역할을 한다(검증 무수정).
   *
   * ⚠ ①·② 와 실제 INSERT 사이에는 틈이 있다(TOCTOU). 완전한 차단이 아니라 사고 축소다.
   */
  async workSave(
    ctx: OutsrcContext,
    dto: OutsrcWorkSaveDto,
    userSeq: number,
    entryIp?: string,
  ): Promise<{ virtWorkSeq?: number }> {
    this.assertWriteEnabled();
    const empSeqs =
      dto.action === 'start'
        ? [await this.prepareStart(ctx, dto)]
        : await this.assertExistingWork(ctx, dto);

    const inner: VirtWorkSaveDto = {
      action: dto.action,
      virtOrderSeq: dto.virtOrderSeq,
      virtWorkSeq: dto.virtWorkSeq,
      procTypeSeq: dto.procTypeSeq,
      procSeq: dto.procSeq,
      stopType: dto.stopType,
      actualQty: dto.actualQty,
      empSeqs,
      userSeq,
    };
    // 업체 귀속은 세션·서버 상수·서버 관측값에서만 온다(AE-5). 요청은 여기에 개입할 수 없다.
    return this.virtRepo.saveWork(inner, this.vendorContext(ctx, entryIp));
  }

  /** 세션과 서버 상수로 업체 귀속 컨텍스트를 만든다. */
  private vendorContext(ctx: OutsrcContext, entryIp?: string): VendorContext {
    const profile = resolveOutsrcProfile(ctx.slug);
    return {
      vendorKey: ctx.vendorKey,
      custSeq: profile?.custSeq ?? null,
      vendorName: profile?.vendorName ?? '',
      entryPath: `/pop/outsourcing/${ctx.slug}`,
      entryIp: entryIp ?? null,
    };
  }

  /** start 선행검사 — 중복 공정 차단 후 빈 슬롯 하나를 배정해 돌려준다. */
  private async prepareStart(
    ctx: OutsrcContext,
    dto: OutsrcWorkSaveDto,
  ): Promise<number> {
    if (dto.procTypeSeq == null || dto.procSeq == null) {
      throw new BadRequestException('공정 정보(procTypeSeq/procSeq)가 필요합니다.');
    }
    const profile = resolveOutsrcProfile(ctx.slug);
    if (!profile) throw new ForbiddenException('알 수 없는 외주 페이지입니다.');

    if (
      await this.outsrcRepo.isProcAlreadyRunning(
        dto.virtOrderSeq,
        dto.procTypeSeq,
        dto.procSeq,
      )
    ) {
      throw new BadRequestException('이미 시작된 공정입니다.');
    }

    const all = slotEmpSeqs(profile);
    const occupied = await this.outsrcRepo.findOccupiedSlots(all);
    const free = all.find((e) => !occupied.has(e));
    if (free === undefined) {
      throw new BadRequestException(
        `이 업체의 동시 작업 상한(${profile.slots})에 도달했습니다.`,
      );
    }
    return free;
  }

  /**
   * start 외 동작(end·stop·delete)의 대상 검증.
   * 실적행이 세션 구역 소속이어야 한다 — `delete` 는 물리 삭제이므로
   * 대조가 빠지면 타 구역·타사 실적이 지워진다.
   */
  private async assertExistingWork(
    ctx: OutsrcContext,
    dto: OutsrcWorkSaveDto,
  ): Promise<number[]> {
    if (dto.virtWorkSeq == null) {
      throw new BadRequestException('virtWorkSeq 가 필요합니다.');
    }
    await this.assertWorkInZone(ctx, dto.virtWorkSeq);
    return [];
  }

  /**
   * 작업자행 수정 — 수량만.
   * DTO 가 `action:'qty'` 만 받으므로 시간 수정은 400 으로 걸러지고 repository 에 닿지 않는다.
   */
  async workerSave(
    ctx: OutsrcContext,
    dto: OutsrcWorkerSaveDto,
    userSeq: number,
  ): Promise<unknown> {
    this.assertWriteEnabled();
    await this.assertWorkInZone(ctx, dto.virtWorkSeq);
    return this.virtRepo.saveWorker({
      action: 'qty',
      virtWorkSeq: dto.virtWorkSeq,
      workSerl: dto.workSerl,
      empSeq: dto.empSeq,
      empSerl: dto.empSerl,
      actualQty: dto.actualQty,
      userSeq,
    });
  }
}
