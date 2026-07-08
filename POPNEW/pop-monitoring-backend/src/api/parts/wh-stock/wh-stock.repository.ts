import { StockResult } from './wh-stock.util';
import { WhStockQueryDto } from './dto/request/wh-stock.query.dto';

export interface ComboRow { seq: number; name: string; }

export abstract class WhStockRepository {
  abstract fetchBizUnits(): Promise<ComboRow[]>;
  abstract fetchWhKinds(): Promise<ComboRow[]>;
  abstract fetchWarehouses(bizUnit: number): Promise<ComboRow[]>;
  abstract fetchItemAssets(): Promise<ComboRow[]>;
  abstract fetchItemClasses(level: 'L' | 'M' | 'S', parentSeq: number): Promise<ComboRow[]>;
  abstract fetchStock(q: WhStockQueryDto): Promise<StockResult>;
}
