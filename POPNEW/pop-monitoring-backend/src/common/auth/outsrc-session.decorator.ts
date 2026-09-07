import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { resolveOutsrcProfile } from 'src/api/outsrc/outsrc.profiles';
import { PopOutsrcSession, popSessionKind } from './pop-session.util';

export type OutsrcContext = PopOutsrcSession['outsrc'] & {
  /**
   * 이 페이지가 다룰 수 있는 작업구역 — **서버 상수(프로필)에서** 온다.
   *
   * 세션이나 요청이 주장하는 값이 아니다. 대부분 1개이고 강호산업만 2개다.
   * 요청은 이 집합 밖의 구역을 지정할 수 없다.
   */
  zones: readonly number[];
  /**
   * 외주 단말 세션인가.
   *
   * `true`  — 외주업체가 자기 링크로 들어왔다. 실적에 **업체 귀속을 기록**한다.
   * `false` — 사내 로그인 사용자가 같은 화면을 열었다. 구역은 URL 이 정하고
   *           **귀속은 남기지 않는다**(사내 입력분은 `VendorKey IS NULL` 이 정상이다).
   */
  isVendor: boolean;
};

/**
 * 외주 화면의 구역·업체 컨텍스트를 주입한다.
 *
 * ★ 두 갈래다 — 미들웨어가 **로그인 사용자에게는 외주 세션을 발급하지 않기 때문**이다
 *   (라인 페이지와 같은 관행). 그래서 사내 관리자가 외주 화면을 열면 세션에 `outsrc` 가 없다.
 *
 *   ① 외주 세션 → 세션 값을 쓴다. **요청이 보낸 `slug` 는 무시한다** — 외주가 자기 업체·구역을
 *      주장할 수 없어야 귀속이 성립한다.
 *   ② 로그인 세션 → 요청 `slug` 로 서버 상수에서 프로필을 찾는다. 이미 사내 권한자이므로
 *      어느 업체 화면이든 열어 볼 수 있고, 대신 **업체 귀속은 남기지 않는다.**
 *
 * 둘 다 아니면 401. 복수 클레임 세션도 401(`popSessionKind` 가 던진다).
 */
export const OutsrcCtx = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): OutsrcContext => {
    const req = ctx.switchToHttp().getRequest();
    const session = req.popSession;
    if (!session) throw new UnauthorizedException('로그인이 필요합니다.');

    let kind: string;
    try {
      kind = popSessionKind(session);
    } catch {
      throw new UnauthorizedException('로그인이 필요합니다.');
    }

    // ① 외주 단말 — 세션이 정본이다
    if (kind === 'outsrc') {
      const outsrc = session.outsrc as PopOutsrcSession['outsrc'] | undefined;
      if (!outsrc || typeof outsrc.procLocSeq !== 'number' || !outsrc.vendorKey) {
        throw new UnauthorizedException('외주 세션이 아닙니다.');
      }
      const p = resolveOutsrcProfile(outsrc.slug);
      return {
        ...outsrc,
        zones: p ? p.zones.map((z) => z.procLocSeq) : [outsrc.procLocSeq],
        isVendor: true,
      };
    }

    // ② 사내 로그인 — URL 의 slug 로 화면을 특정한다
    if (kind === 'login') {
      const raw =
        (req.query?.slug as string | undefined) ??
        (req.body?.slug as string | undefined);
      const profile = resolveOutsrcProfile(raw);
      if (!profile) {
        throw new UnauthorizedException(
          '어느 외주 화면인지 알 수 없습니다 (slug 누락).',
        );
      }
      return {
        slug: profile.slug,
        vendorKey: profile.vendorKey,
        procLocSeq: profile.procLocSeq,
        zones: profile.zones.map((z) => z.procLocSeq),
        isVendor: false,
      };
    }

    // kiosk 등 다른 비로그인 세션
    throw new UnauthorizedException('외주 세션이 아닙니다.');
  },
);
