import { Injectable } from '@nestjs/common';
import { SvcShipmentRepository } from './shipment.repository';

@Injectable()
export class SvcShipmentService {
  constructor(private readonly repo: SvcShipmentRepository) {}
  async list(params: Record<string, string>): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const rows = await this.repo.query(params);
    return { total: rows.length, rows };
  }
}
