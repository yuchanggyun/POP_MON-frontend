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
import type { StatusRow, ZoneProcState } from './outsrc.repository';
import { compareByModelSerial } from './outsrc.sort';
import {
  familyZones,
  resolveOutsrcProfile,
  slotEmpSeqs,
} from './outsrc.profiles';
import {
  OutsrcVirtOrdersQueryDto,
  OutsrcVirtProcsQueryDto,
  OutsrcVirtWorkersQueryDto,
} from './dto/outsrc-query.dto';
import {
  OutsrcCompleteDto,
  OutsrcWorkSaveDto,
  OutsrcWorkerSaveDto,
} from './dto/outsrc-write.dto';

/** CP 사업부. 외주 페이지는 CP 붐제관 전용이므로 서버가 고정한다 — 요청에서 받지 않는다. */
const CP_FACT_UNIT = 2;

/**
 * 외주 전용 조회 서비스.
 *
 * 기존 `pop-virt-work-entry` 의 repository 함수를 **재사용**하고, 그 위에
 * 구역 필터를 서버에서 덧씌운다. 기존 파일은 수정하지 않는다.
 *
 * 구역 범위는 `OUTSRC_ZONE_SCOPE` 로 정한다 — `all` 일 때만 그 slug 가 속한 family(붐/프레임)
 * 전체, 그 외(기본)는 자기 구역. 어느 쪽이든 **자기 family 밖은 차단**되고 **업체 귀속은 기록**된다.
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
  /**
   * 구역 범위 — `'own'`(자기 구역 1개, 강호산업은 2개) 또는 `'all'`(그 slug 의 family 전체).
   *
   * 초기 운영에서는 어느 업체가 어느 구역을 맡을지 확정하기 어려워 서버 env 에 **`all` 을 넣어 연다**
   * (사용자 지시 2026-09-07). 구역 배정이 굳으면 그 줄을 지우기만 하면 `own` 으로 돌아온다.
   *
   * ★ `all` 이어도 **자기 family(붐 또는 프레임) 밖은 여전히 차단**된다 — 전면 개방이 아니다.
   * ★ `all` 이어도 **업체 귀속(`VendorKey`)은 그대로 기록된다** — 사전 차단이 사라질 뿐
   *   「누가 입력했는지」는 남는다.
   */
  private zoneScope(): 'own' | 'all' {
    // ★ 기본값은 좁은 쪽(own)이다 — env 를 잃거나 오타가 나면 **넓어지지 않고 좁아진다**.
    //   개방은 서버 env 에 명시적으로 `all` 을 적었을 때만 일어난다.
    return this.config.get('OUTSRC_ZONE_SCOPE') === 'all' ? 'all' : 'own';
  }

  /**
   * 이 세션이 접근 가능한 구역 집합.
   *
   * `own` 은 세션(프로필)이 정한 구역 그대로다(강호산업처럼 한 페이지가 2구역을
   * 다룰 수 있어 `ctx.procLocSeq` 하나만으로는 좁다 — `ctx.zones` 전체를 쓴다).
   * `all` 은 **그 slug 가 속한 family** 전체다(2026-09-08 부터 — 이전에는 붐 고정값이었다).
   * 어느 쪽이든 다른 family 의 구역은 섞이지 않는다.
   */
  private allowedZones(ctx: OutsrcContext): readonly number[] {
    return this.zoneScope() === 'own' ? ctx.zones : familyZones(ctx.slug);
  }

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
  async fetchVirtOrders(
    ctx: OutsrcContext,
    q: OutsrcVirtOrdersQueryDto,
  ): Promise<Row[]> {
    await this.assertZoneIdentity(ctx);
    const [orders, zoneStat] = await Promise.all([
      this.virtRepo.fetchVirtOrders({
        factUnit: CP_FACT_UNIT,
        status: q.status,
        fromDate: q.fromDate,
        toDate: q.toDate,
      }),
      this.outsrcRepo.fetchZoneProcs(ctx.zones),
    ]);
    const stat = OutsrcService.zoneStat(zoneStat);
    const steps = await this.outsrcRepo.fetchOrderBoomSteps();
    // 프레임제관은 단(段) 개념이 없다 — 검사 공정(ProcTypeProcNo=2)이 「단」으로 잘못 세이지 않도록 null 로 둔다
    const family = resolveOutsrcProfile(ctx.slug)?.family ?? 'boom';
    // ★ **이 구역에 계획공정이 있는 지시만** 남긴다.
    //
    //   목록 조회는 사업부·상태로만 걸러 오므로, 강호산업처럼 **별도 템플릿**으로 구성된
    //   구역이 생기면 서로의 지시가 상대 페이지에 섞여 보인다. 그 구역 공정이 아예 없는
    //   지시는 그 페이지에서 할 일이 없다 — 템플릿을 묻지 않고 계획행 유무로 가른다.
    //
    //   실측(ERP-DB-MAIN/EVDM · 2026-09-07 23:2x · READ-ONLY): 지금은 TS75 지시 363건이
    //   7구역 전부에 계획행을 갖고 있어 **빠지는 지시가 0건**이다 — 현재 화면은 그대로다.
    //
    // 정렬은 **기종 → 호기**다. 공용 repository 의 ORDER BY(지시번호 역순)는 발행 순서라
    // 같은 기종이 표 여기저기에 흩어진다 — 현장은 기종·호기로 찾는다.
    //
    // 진행률 분모는 **그 기종의 단수까지**다 — 4단짜리 호기에 5·6단을 세면 영원히 100% 가 안 된다.
    return [...orders]
      .filter((o) => stat.has(Number(o.VirtOrderSeq)))
      .sort(compareByModelSerial)
      .map((o) => {
        const byZone = stat.get(Number(o.VirtOrderSeq));
        // 화면이 완료 버튼을 구역마다 그린다 — 프로필 순서를 그대로 따른다
        const zones = (resolveOutsrcProfile(ctx.slug)?.zones ?? []).map((z) => {
          const st = byZone?.get(z.procLocSeq);
          const total = st?.total ?? 0;
          return {
            ProcLocSeq: z.procLocSeq,
            ProcName: z.procName,
            Total: total,
            WithWork: st?.withWork ?? 0,
            DoneCnt: st?.done ?? 0,
            Done: total > 0 && (st?.done ?? 0) === total ? 1 : 0,
          };
        });
        const total = zones.reduce((n, z) => n + z.Total, 0);
        const doneCnt = zones.reduce((n, z) => n + z.DoneCnt, 0);
        return {
          ...o,
          BoomSteps:
            family === 'frame'
              ? null
              : (steps.get(Number(o.VirtOrderSeq)) ?? null),
          Zones: zones,
          // 진행률은 이 페이지가 맡은 구역 전체 기준이다
          ZoneTotal: total,
          ZoneWithWork: zones.reduce((n, z) => n + z.WithWork, 0),
          ZoneDoneCnt: doneCnt,
          ZoneDone: total > 0 && doneCnt === total ? 1 : 0,
        };
      });
  }

  /** 구역 신원 확인 결과 캐시 — 한 번 확인하면 재기동 전까지 다시 묻지 않는다 */
  private zoneNameCache: Map<number, string> | null = null;

  /**
   * 이 페이지가 보는 구역이 **정말 그 구역인지** 확인한다.
   *
   * 구역 번호는 템플릿 등록 세션이 정하며 우리가 고르지 않는다. 예상과 다른 번호로
   * 등록되면 화면은 조용히 **남의 구역**을 자기 것처럼 보여 준다 — 번호만으로는
   * 그 사실을 알 수 없으므로 등록명을 대조한다.
   *
   * 아직 등록 전이면 「없음」이라고 분명히 말한다. 빈 화면은 고장으로 보인다.
   */
  private async assertZoneIdentity(ctx: OutsrcContext): Promise<void> {
    // 기대 이름은 세션이 아니라 **서버 상수**에서 온다 — 요청이 주장할 수 없어야 한다
    const profile = resolveOutsrcProfile(ctx.slug);
    if (!profile) return; // 프로필이 없으면 앞단(OutsrcCtx)에서 이미 걸린다

    this.zoneNameCache ??= await this.outsrcRepo.fetchZoneNames();
    // 페이지가 다루는 **모든** 구역을 확인한다 — 하나만 맞아도 나머지가 남의 구역일 수 있다
    for (const z of profile.zones) {
      const actual = this.zoneNameCache.get(z.procLocSeq);
      if (actual === undefined) {
        throw new BadRequestException(
          `작업구역이 아직 등록되지 않았습니다 — ProcLocSeq ${z.procLocSeq}` +
            ` (${z.expectedLocName}). 템플릿 등록이 끝난 뒤 이용할 수 있습니다.`,
        );
      }
      if (actual !== z.expectedLocName) {
        throw new BadRequestException(
          `작업구역 번호가 예상과 다릅니다 — ${z.procLocSeq} 는 '${actual}' 로` +
            ` 등록되어 있습니다(기대: '${z.expectedLocName}'). 프로필 정정이 필요합니다.`,
        );
      }
    }
  }

  /**
   * 구역의 공정 상태를 **지시 × 구역**으로 집계한다.
   *
   * ★ 단수를 자르지 않는다. **계획 전개가 이미 호기별 단수만큼만 깔려 있다**
   *   (전개 공정수 = 단수 × 7구역 + 검사 2, 실측 363건 전수 일치). 계획에 있는 행이
   *   곧 그 호기가 해야 할 일이므로, 그 위에 코드가 또 자르면 **있는 단을 감춘다** —
   *   실제로 기종 기준 표로 자르던 판에서 CP37ZXM 0007 호기의 5단이 감춰지고 있었다.
   *
   * 구역별로 나누는 이유: 한 페이지가 두 구역을 다룰 수 있고(강호산업), 담당이
   * 공정별로 달라 **완료도 구역 단위로 따로** 눌러야 하기 때문이다.
   */
  private static zoneStat(
    procs: ZoneProcState[],
  ): Map<
    number,
    Map<number, { total: number; withWork: number; done: number }>
  > {
    const out = new Map<
      number,
      Map<number, { total: number; withWork: number; done: number }>
    >();
    for (const p of procs) {
      const byZone = out.get(p.VirtOrderSeq) ?? new Map();
      const cur = byZone.get(p.ProcLocSeq) ?? {
        total: 0,
        withWork: 0,
        done: 0,
      };
      cur.total += 1;
      if (p.HasWork) cur.withWork += 1;
      if (p.EndYN === '1') cur.done += 1;
      byZone.set(p.ProcLocSeq, cur);
      out.set(p.VirtOrderSeq, byZone);
    }
    return out;
  }

  /**
   * 요청이 지정한 구역이 이 페이지 것인지 확인한다.
   *
   * 구역이 하나뿐이면 생략을 허용한다(그 구역으로 본다). 여럿이면 **반드시 지정**해야
   * 한다 — 기본값을 두면 담당이 다른 공정을 대신 완료시킬 수 있다.
   */
  private resolveZone(ctx: OutsrcContext, given?: number): number {
    if (given === undefined) {
      if (ctx.zones.length === 1) return ctx.zones[0];
      throw new BadRequestException(
        '어느 구역인지 지정해야 합니다 — 이 화면은 구역을 둘 이상 다룹니다.',
      );
    }
    if (!ctx.zones.includes(given)) {
      throw new BadRequestException(
        `이 화면에서 다룰 수 없는 작업구역입니다 (${given}).`,
      );
    }
    return given;
  }

  /**
   * 기종별 단수 **분포** — 마스터 화면용(읽기 전용).
   *
   * 정본은 계획이다. 기종 하나에 단수가 여러 개 나올 수 있으므로(호기별로 다르다)
   * 최소~최대와 호기 수를 함께 돌려준다.
   */
  async fetchModelSteps(): Promise<Row[]> {
    const spread = await this.outsrcRepo.fetchModelStepSpread();
    return spread.map((e) => ({
      ...e,
      IsUniform: e.MinStep === e.MaxStep ? 1 : 0,
    })) as unknown as Row[];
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
    const zones = this.allowedZones(ctx);
    const rows = await this.virtRepo.fetchVirtProcs(q);
    return rows.filter((r) => zones.includes(Number(r.ProcLocSeq)));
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
   * 그 slug 가 속한 family(붐 또는 프레임) 전체 진행현황 — 읽기 전용.
   *
   * 「자기 구역 1개」 원칙의 명시적 예외다. 구역 목록은 서버 상수이며 요청에서 받지 않는다.
   * 업체는 남의 구역 **진행 상태**를 볼 수 있지만 그 구역에 쓰지는 못한다(쓰기 경로 미적용).
   * ★ 붐 slug 는 붐 9구역만, 프레임 slug 는 프레임 8구역만 본다 — family 가 섞이지 않는다.
   */
  async fetchStatus(ctx: OutsrcContext, status?: number): Promise<StatusRow[]> {
    const rows = await this.outsrcRepo.fetchStatusRows(
      status,
      familyZones(ctx.slug),
    );
    // 단을 걸러내지 않는다 — 계획에 있는 행이 곧 그 호기가 해야 할 일이다.
    // 화면은 받은 순서대로 호기 블록을 만든다 — 좌측 표와 **같은 순서**여야
    // 두 화면을 오갈 때 같은 호기를 같은 자리에서 찾는다.
    return [...rows].sort(compareByModelSerial);
  }

  /**
   * 실적행이 접근 가능한 구역에 속하는지 확인한다. 아니면 403.
   * 구역을 판정할 수 없는 행(마스터 없음)도 거부한다 — 「모르면 막는다」.
   */
  async assertWorkInZone(
    ctx: OutsrcContext,
    virtWorkSeq: number,
  ): Promise<void> {
    const loc = await this.outsrcRepo.findWorkProcLocSeq(virtWorkSeq);
    if (loc === null || !this.allowedZones(ctx).includes(loc)) {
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
    // 업체 귀속은 **외주 단말 세션일 때만** 기록한다. 사내 로그인 입력분은
    // `VendorKey IS NULL` 로 남는 것이 정상이다(§3.2 「귀속 미상 행」과 같은 상태).
    return this.virtRepo.saveWork(
      inner,
      ctx.isVendor ? this.vendorContext(ctx, entryIp) : undefined,
    );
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
      throw new BadRequestException(
        '공정 정보(procTypeSeq/procSeq)가 필요합니다.',
      );
    }
    const profile = resolveOutsrcProfile(ctx.slug);
    if (!profile) throw new ForbiddenException('알 수 없는 외주 페이지입니다.');

    // 시작하려는 공정이 접근 가능한 구역인지 — 조회가 넓어졌으므로 쓰기도 같은 축으로 막는다
    const procLoc = await this.outsrcRepo.findPlanProcLoc(
      dto.virtOrderSeq,
      dto.procTypeSeq,
      dto.procSeq,
    );
    if (procLoc === null || !this.allowedZones(ctx).includes(procLoc)) {
      throw new ForbiddenException('이 작업구역의 공정이 아닙니다.');
    }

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
   * **구역 단위 완료** — 「이 호기의 제관공정이 끝났다」.
   *
   * 현장은 공정 하나하나가 아니라 구역 단위로 판단한다. 그 지시의 이 구역 실적행을
   * 한 번에 세우고, 갱신 후 현황을 다시 읽어 **정말 전부 끝났는지**를 돌려준다 —
   * 실적이 아직 없는 공정이 남아 있으면 완료로 보지 않는다.
   *
   * 구역은 세션(외주) 또는 화면 식별자(사내)가 정하며 요청이 지정할 수 없다.
   */
  async setComplete(
    ctx: OutsrcContext,
    dto: OutsrcCompleteDto,
    userSeq: number,
  ): Promise<{
    done: boolean;
    updated: number;
    total: number;
    withWork: number;
  }> {
    this.assertWriteEnabled();
    await this.assertZoneIdentity(ctx);
    const zone = this.resolveZone(ctx, dto.procLocSeq);
    const updated = await this.outsrcRepo.setZoneEndYn(
      dto.virtOrderSeq,
      zone,
      dto.done,
      userSeq,
    );
    if (updated === 0) {
      throw new BadRequestException(
        '완료여부를 바꿀 수 없습니다 — 이 구역에 저장된 실적이 없습니다.',
      );
    }
    const stat = OutsrcService.zoneStat(
      await this.outsrcRepo.fetchZoneProcs([zone]),
    )
      .get(dto.virtOrderSeq)
      ?.get(zone);
    const total = stat?.total ?? 0;
    return {
      done: total > 0 && (stat?.done ?? 0) === total,
      updated,
      total,
      withWork: stat?.withWork ?? 0,
    };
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
