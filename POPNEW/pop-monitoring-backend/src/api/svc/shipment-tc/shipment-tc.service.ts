import { Injectable } from '@nestjs/common';
import { SvcShipmentTcRepository } from './shipment-tc.repository';

@Injectable()
export class SvcShipmentTcService {
  constructor(private readonly repo: SvcShipmentTcRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
