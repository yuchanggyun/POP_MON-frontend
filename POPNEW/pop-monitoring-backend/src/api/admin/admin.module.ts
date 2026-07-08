import { Module } from '@nestjs/common';
import { PatchHistoryModule } from './patch-history/patch-history.module';

@Module({ imports: [PatchHistoryModule] })
export class AdminModule {}
