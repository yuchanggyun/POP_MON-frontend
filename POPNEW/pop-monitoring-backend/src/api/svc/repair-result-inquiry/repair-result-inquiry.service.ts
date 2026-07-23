import { Injectable } from '@nestjs/common';
import {
  RepairResultInquiryRow,
  SvcRepairResultInquiryRepository,
} from './repair-result-inquiry.repository';
import { RepairResultInquiryQueryDto } from './dto/request';

@Injectable()
export class SvcRepairResultInquiryService {
  constructor(private readonly repo: SvcRepairResultInquiryRepository) {}
  async list(
    params: RepairResultInquiryQueryDto,
  ): Promise<{ total: number; rows: RepairResultInquiryRow[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
