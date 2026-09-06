import { Module } from '@nestjs/common';
import { MssqlModule } from 'src/infra/mssql/mssql.module';
import { PopVirtWorkEntryProcRepository } from 'src/api/at/pop-virt-work-entry/pop-virt-work-entry.proc.repository';
import { OutsrcController } from './outsrc.controller';
import { OutsrcService } from './outsrc.service';
import { OutsrcRepository } from './outsrc.repository';

/**
 * CP 붐제관 외주 전용 모듈.
 * 가상지시 repository 를 재사용하되(같은 클래스를 provider 로 등록), 기존
 * `PopVirtWorkEntryModule` 은 건드리지 않는다.
 */
@Module({
  imports: [MssqlModule],
  controllers: [OutsrcController],
  providers: [OutsrcService, OutsrcRepository, PopVirtWorkEntryProcRepository],
})
export class OutsrcModule {}
