import { Module } from '@nestjs/common';
import { SvcMenuController } from './menu/svc-menu.controller';
import { SvcMenuService } from './menu/svc-menu.service';
import { SvcMenuRepository } from './menu/svc-menu.repository';

@Module({
  controllers: [SvcMenuController],
  providers: [SvcMenuService, SvcMenuRepository],
})
export class SvcModule {}
