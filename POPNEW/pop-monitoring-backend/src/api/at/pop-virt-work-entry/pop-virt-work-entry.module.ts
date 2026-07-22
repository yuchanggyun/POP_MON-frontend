import { Module } from '@nestjs/common';
import { PopVirtWorkEntryController } from './pop-virt-work-entry.controller';
import { PopVirtWorkEntryService } from './pop-virt-work-entry.service';
import { PopVirtWorkEntryRepository } from './pop-virt-work-entry.repository';
import { PopVirtWorkEntryProcRepository } from './pop-virt-work-entry.proc.repository';

@Module({
  controllers: [PopVirtWorkEntryController],
  providers: [
    PopVirtWorkEntryService,
    {
      provide: PopVirtWorkEntryRepository,
      useClass: PopVirtWorkEntryProcRepository,
    },
  ],
})
export class PopVirtWorkEntryModule {}
