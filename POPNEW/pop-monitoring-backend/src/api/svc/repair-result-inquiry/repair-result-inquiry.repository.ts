import { Injectable } from '@nestjs/common';
import { MssqlService } from '../../../infra/mssql/mssql.service';

@Injectable()
export class SvcRepairResultInquiryRepository {
  constructor(private readonly mssql: MssqlService) {}
  // STUB — Phase 2 화면 에이전트가 실제 조회 로직으로 교체.
  async query(_params: Record<string, string>): Promise<Record<string, unknown>[]> {
    return [];
  }
}
