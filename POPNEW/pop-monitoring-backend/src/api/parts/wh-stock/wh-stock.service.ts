import { Injectable } from '@nestjs/common';
import { ItemClassesQueryDto, WarehousesQueryDto, WhStockQueryDto } from './dto/request/wh-stock.query.dto';
import { WhStockRepository } from './wh-stock.repository';

@Injectable()
export class WhStockService {
  constructor(private readonly repo: WhStockRepository) {}
  fetchBizUnits() { return this.repo.fetchBizUnits(); }
  fetchWhKinds() { return this.repo.fetchWhKinds(); }
  fetchWarehouses(q: WarehousesQueryDto) { return this.repo.fetchWarehouses(q.bizUnit ?? 0); }
  fetchItemAssets() { return this.repo.fetchItemAssets(); }
  fetchItemClasses(q: ItemClassesQueryDto) {
    return this.repo.fetchItemClasses(q.level as 'L' | 'M' | 'S', q.parentSeq ?? 0);
  }
  fetchStock(q: WhStockQueryDto) { return this.repo.fetchStock(q); }
}
