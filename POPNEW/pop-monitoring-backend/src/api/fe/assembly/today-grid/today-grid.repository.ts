import { FeTodayGridQueryWithFactUnit } from './dto/request';
import { FeTodayGridRowDbDto } from './dto/internal/today-grid-row.db.dto';

export abstract class TodayGridRepository {
  abstract findTodayGrid(
    req: FeTodayGridQueryWithFactUnit,
  ): Promise<FeTodayGridRowDbDto[]>;
}
