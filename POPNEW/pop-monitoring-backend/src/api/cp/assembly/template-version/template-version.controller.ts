import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiParam } from '@nestjs/swagger';
import { PopSessionGuard } from '../../../../common/auth/pop-session.guard';
import { TemplateVersionService } from './template-version.service';
import {
  TemplateVersionResponseDto,
  TemplateItemResponseDto,
  CreateTemplateVersionDto,
  CreateTemplateVersionResponseDto,
  ActivateTemplateVersionDto,
} from './dto/template-version.dto';

/**
 * 쓰기 게이트 키 — 총괄 9회차(R-26) **신설**. 종전엔 가드도 게이트도 없었다.
 * ⚠ `.env`에 넣지 않는다 = 기본 OFF(403). 여는 값은 정확히 `=true`.
 */
const WRITE_GATE = 'CP_TEMPLATE_VERSION_WRITE_ENABLED';

function assertWriteEnabled(): void {
  if (process.env[WRITE_GATE] !== 'true') {
    throw new ForbiddenException(
      `템플릿 버전 쓰기가 비활성화되어 있습니다 (${WRITE_GATE}).`,
    );
  }
}

/**
 * 총괄 9회차(R-26 확대 봉쇄): 쓰기 2경로(버전 생성 / 버전 활성화)에 세션 가드 + 쓰기 게이트.
 * ⚠ 가드는 **메서드 단위**로만 건다 — 클래스 레벨로 올리면 같은 파일의 `@Get` 4개
 *   (versions·items·active-version·compare)가 401로 죽어 화면이 즉사한다.
 */
@ApiTags('Template Version')
@Controller('api/cp/assembly/template-version')
export class TemplateVersionController {
  constructor(private readonly service: TemplateVersionService) {}

  /**
   * 템플릿의 모든 버전 조회
   */
  @Get(':templateSeq/versions')
  @ApiOperation({ summary: '템플릿 버전 목록 조회' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiQuery({ name: 'companySeq', required: false, description: '회사 시퀀스' })
  async getVersions(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Query('companySeq') companySeq?: number,
  ): Promise<TemplateVersionResponseDto[]> {
    return this.service.getVersions({
      companySeq: companySeq ? Number(companySeq) : undefined,
      templateSeq,
    });
  }

  /**
   * 특정 버전의 템플릿 항목 조회
   */
  @Get(':templateSeq/items')
  @ApiOperation({ summary: '템플릿 항목 조회 (버전별)' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiQuery({ name: 'versionNo', required: false, description: '버전 번호 (미지정시 최신 활성 버전)' })
  @ApiQuery({ name: 'companySeq', required: false, description: '회사 시퀀스' })
  async getTemplateItems(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Query('versionNo') versionNo?: number,
    @Query('companySeq') companySeq?: number,
  ): Promise<TemplateItemResponseDto[]> {
    return this.service.getTemplateItems({
      companySeq: companySeq ? Number(companySeq) : undefined,
      templateSeq,
      versionNo: versionNo ? Number(versionNo) : undefined,
    });
  }

  /**
   * 현재 활성 버전 번호 조회
   */
  @Get(':templateSeq/active-version')
  @ApiOperation({ summary: '현재 활성 버전 번호 조회' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiQuery({ name: 'referenceDate', required: false, description: '기준일 (YYYYMMDD)' })
  @ApiQuery({ name: 'companySeq', required: false, description: '회사 시퀀스' })
  async getActiveVersion(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Query('referenceDate') referenceDate?: string,
    @Query('companySeq') companySeq?: number,
  ): Promise<{ versionNo: number }> {
    const versionNo = await this.service.getActiveVersionNo(
      companySeq ? Number(companySeq) : 1,
      templateSeq,
      referenceDate,
    );
    return { versionNo };
  }

  /**
   * 새 버전 생성
   */
  @Post(':templateSeq/versions')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '새 버전 생성' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  async createVersion(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Body() body: Omit<CreateTemplateVersionDto, 'templateSeq'>,
  ): Promise<CreateTemplateVersionResponseDto> {
    assertWriteEnabled();
    return this.service.createVersion({
      ...body,
      templateSeq,
    });
  }

  /**
   * 버전 활성화
   */
  @Post(':templateSeq/versions/:versionNo/activate')
  @UseGuards(PopSessionGuard)
  @ApiOperation({ summary: '버전 활성화' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiParam({ name: 'versionNo', description: '버전 번호' })
  async activateVersion(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Param('versionNo', ParseIntPipe) versionNo: number,
    @Body() body: Omit<ActivateTemplateVersionDto, 'templateSeq' | 'versionNo'>,
  ): Promise<{ success: boolean; message: string }> {
    assertWriteEnabled();
    return this.service.activateVersion({
      ...body,
      templateSeq,
      versionNo,
    });
  }

  /**
   * 버전 비교
   */
  @Get(':templateSeq/compare')
  @ApiOperation({ summary: '두 버전 비교' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiQuery({ name: 'fromVersion', required: true, description: '비교 시작 버전' })
  @ApiQuery({ name: 'toVersion', required: true, description: '비교 대상 버전' })
  @ApiQuery({ name: 'companySeq', required: false, description: '회사 시퀀스' })
  async compareVersions(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Query('fromVersion', ParseIntPipe) fromVersion: number,
    @Query('toVersion', ParseIntPipe) toVersion: number,
    @Query('companySeq') companySeq?: number,
  ): Promise<{
    added: TemplateItemResponseDto[];
    removed: TemplateItemResponseDto[];
    modified: Array<{
      from: TemplateItemResponseDto;
      to: TemplateItemResponseDto;
    }>;
  }> {
    return this.service.compareVersions(
      templateSeq,
      fromVersion,
      toVersion,
      companySeq ? Number(companySeq) : undefined,
    );
  }
}
