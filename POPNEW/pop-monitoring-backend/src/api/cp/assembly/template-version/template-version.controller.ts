import {
  Controller,
  Get,
  Post,
  Query,
  Body,
  Param,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiParam } from '@nestjs/swagger';
import { TemplateVersionService } from './template-version.service';
import {
  TemplateVersionResponseDto,
  TemplateItemResponseDto,
  CreateTemplateVersionDto,
  CreateTemplateVersionResponseDto,
  ActivateTemplateVersionDto,
} from './dto/template-version.dto';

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
  @ApiOperation({ summary: '새 버전 생성' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  async createVersion(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Body() body: Omit<CreateTemplateVersionDto, 'templateSeq'>,
  ): Promise<CreateTemplateVersionResponseDto> {
    return this.service.createVersion({
      ...body,
      templateSeq,
    });
  }

  /**
   * 버전 활성화
   */
  @Post(':templateSeq/versions/:versionNo/activate')
  @ApiOperation({ summary: '버전 활성화' })
  @ApiParam({ name: 'templateSeq', description: '템플릿 시퀀스' })
  @ApiParam({ name: 'versionNo', description: '버전 번호' })
  async activateVersion(
    @Param('templateSeq', ParseIntPipe) templateSeq: number,
    @Param('versionNo', ParseIntPipe) versionNo: number,
    @Body() body: Omit<ActivateTemplateVersionDto, 'templateSeq' | 'versionNo'>,
  ): Promise<{ success: boolean; message: string }> {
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
