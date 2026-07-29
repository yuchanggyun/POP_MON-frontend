import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Injectable,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  UseGuards,
  type CanActivate,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../common/auth/pop-session.guard';
import { SessionUserSeq } from '../../../common/auth/session-user.decorator';
import { CategoryBodyDto } from './dto/request/category.dto';
import { BulkBodyDto, ItemSearchQueryDto, MappingBodyDto } from './dto/request/mapping.dto';
import { ItemCategoryService } from './item-category.service';

/**
 * 쓰기 게이트 키 — 총괄 9회차(R-26 확대 봉쇄)에서 **신설**. 이 컨트롤러는 그전까지
 * 가드도 게이트도 없었다(= 끌 수단조차 없는 무인증 쓰기 5경로).
 *
 * ⚠ `.env`에 넣지 않는다 = 기본 OFF(403). 개방은 NET-ZERO 검증 + 총괄·사장 확인 후에만(H6).
 *   여는 값은 정확히 `PARTS_CATEGORY_WRITE_ENABLED=true` 다(`1`·`yes`는 열리지 않는다).
 */
const WRITE_GATE = 'PARTS_CATEGORY_WRITE_ENABLED';

/**
 * 게이트 — svc/reception 관용구(process.env 직접 조회 + ForbiddenException)를 따르되
 * **핸들러 본문이 아니라 가드 계층**에 둔다. 두 가지 이유:
 *
 *  ① 방어 순서. NestJS 실행 순서는 Guard → Pipe → Handler다. svc/reception은 본문 DTO가
 *     클래스가 아니라(인터페이스) 검증이 없어 핸들러 안의 게이트가 사실상 제일 먼저 걸리지만,
 *     이 컨트롤러는 `CategoryBodyDto`·`MappingBodyDto`·`BulkBodyDto` 3종이 붙어 있어
 *     핸들러에 두면 **ValidationPipe(400)가 게이트(403)를 앞질러** 총괄이 명시한
 *     "인증(401) → 게이트(403) → payload(400)"가 깨진다(실측: 유효세션+`{}` → 400).
 *  ② 조건은 `!== 'true'`로 조인다. `!process.env.KEY` 형태는 `KEY=false`로도 열려 버려
 *     "기본 차단"이 사람의 실수 한 번에 무너진다.
 *
 * 의존성이 없으므로 모듈 providers 등록이 필요 없다(공유 파일 무변경 — S-03).
 */
@Injectable()
export class ItemCategoryWriteGateGuard implements CanActivate {
  canActivate(): boolean {
    if (process.env[WRITE_GATE] !== 'true') {
      throw new ForbiddenException(
        `품목카테고리 쓰기가 비활성화되어 있습니다 (${WRITE_GATE}).`,
      );
    }
    return true;
  }
}

/** 인증 → 게이트 순서 고정. 배열 순서가 곧 실행 순서다(뒤집으면 미인증자가 403을 본다). */
const WRITE_GUARDS = [PopSessionGuard, ItemCategoryWriteGateGuard] as const;

/**
 * 품목 카테고리 마스터 CRUD + 품목 매핑 (설계 §4) — 쓰기는 전부 트랜잭션+Log.
 *
 * 총괄 9회차(R-26 확대 봉쇄) 조치 3종:
 *  ① 쓰기 5경로에 `@UseGuards(...WRITE_GUARDS)` — **메서드 단위**로만 건다.
 *     클래스 레벨로 올리면 같은 파일의 `@Get` 2개(조회·품목검색)가 401로 죽어 화면이 즉사한다.
 *     (총괄 실증: 쿠키·헤더 없는 `POST /api/parts/item-categories {}` → 400 = DTO까지 도달했다.
 *      방어 순서는 인증(401) → 게이트(403) → payload(400) 여야 한다.)
 *  ② 쓰기 게이트 `PARTS_CATEGORY_WRITE_ENABLED` 신설(기본 OFF).
 *  ③ 감사 귀속 `LogUserSeq`를 **세션에서만** 취한다(S-11). 종전에는 서비스가 `0`을 하드코딩해
 *     넘겼고 repo가 env `PARTS_CATEGORY_USER_SEQ`(=603)로 대체했다 — 누가 쓰든 로그가 603이었다.
 *     이제 `@SessionUserSeq()`가 유일한 출처이며 요청 본문의 userSeq는 읽지도 않는다.
 */
@ApiTags('Parts Item Category')
@Controller('/api/parts')
export class ItemCategoryController {
  constructor(private readonly service: ItemCategoryService) {}

  @Get('/item-categories') fetchCategories() { return this.service.fetchCategories(); }

  @Post('/item-categories')
  @UseGuards(...WRITE_GUARDS)
  create(@Body() body: CategoryBodyDto, @SessionUserSeq() userSeq: number) {
    return this.service.createCategory(body, userSeq);
  }

  @Put('/item-categories/:categorySeq')
  @UseGuards(...WRITE_GUARDS)
  update(
    @Param('categorySeq', ParseIntPipe) categorySeq: number,
    @Body() body: CategoryBodyDto,
    @SessionUserSeq() userSeq: number,
  ) {
    return this.service.updateCategory(categorySeq, body, userSeq);
  }

  @Delete('/item-categories/:categorySeq')
  @UseGuards(...WRITE_GUARDS)
  remove(
    @Param('categorySeq', ParseIntPipe) categorySeq: number,
    @SessionUserSeq() userSeq: number,
  ) {
    return this.service.deleteCategory(categorySeq, userSeq);
  }

  @Get('/item-category-items') searchItems(@Query() q: ItemSearchQueryDto) { return this.service.searchItems(q); }

  @Put('/item-category-items')
  @UseGuards(...WRITE_GUARDS)
  assignItems(@Body() body: MappingBodyDto, @SessionUserSeq() userSeq: number) {
    return this.service.assignItems(body, userSeq);
  }

  /**
   * 엑셀 일괄. `dryRun:true`(화면의 업로드 미리보기)도 같은 게이트에 걸린다 — 검증 경로가
   * DB를 읽어 카테고리·품목 마스터를 훑고, 무엇보다 같은 엔드포인트를 인증 없이 열어 두면
   * `dryRun:false`와의 경계가 코드 한 줄 차이로 무너진다. 미리보기까지 막히는 UX 영향은
   * 게이트 개방 결정(총괄)과 함께 판단한다.
   */
  @Post('/item-category-items/bulk')
  @UseGuards(...WRITE_GUARDS)
  bulk(@Body() body: BulkBodyDto, @SessionUserSeq() userSeq: number) {
    return this.service.bulk(body, userSeq);
  }
}
