import { MonitorEvent, SummaryRow, RouteRow, ErrorRow, BucketRow } from './monitor.types';

export abstract class MonitorRepository {
  abstract insertBatch(events: MonitorEvent[]): Promise<void>;
  abstract summary(from: string, to: string): Promise<SummaryRow>;
  abstract byRoute(from: string, to: string, limit: number): Promise<RouteRow[]>;
  abstract errors(from: string, to: string, limit: number): Promise<ErrorRow[]>;
  abstract timeseries(from: string, to: string, bucket: 'hour' | 'day'): Promise<BucketRow[]>;
}
