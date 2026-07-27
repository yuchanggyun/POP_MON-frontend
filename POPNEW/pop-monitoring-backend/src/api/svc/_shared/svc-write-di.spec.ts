import { Test } from '@nestjs/testing';
import { MssqlService } from 'src/infra/mssql/mssql.service';
import { SvcWarrantyPeriodModule } from '../warranty-period/warranty-period.module';
import { SvcReceptionModule } from '../reception/reception.module';
import { SvcRepairResultModule } from '../repair-result/repair-result.module';

/**
 * 회귀 방지: warranty-period.write.repository.ts / reception.write.repository.ts /
 * repair-result.write.repository.ts 3개 write repository는 생성자 2번째 파라미터로
 * 미데코레이트 inline object 타입(`deps: {...} = {}`)을 받는다. TS는 이런 타입에
 * `design:paramtypes` 메타데이터를 방출할 수 없어 토큰이 `Object`가 되고, Nest DI는
 * 해당 토큰의 provider를 찾지 못해 `UnknownDependenciesException`으로 앱 부팅 자체가
 * 실패한다(jest 유닛테스트는 `new Repo(mssql, deps)`로 직접 생성해 이 경로를 우회하므로
 * 여태 미검출). 이 스펙은 실제 Nest DI 그래프를 컴파일해 부팅 가능성을 검증한다.
 */
describe('svc write repository DI 부팅', () => {
  it('SvcWarrantyPeriodModule DI 그래프가 해석된다', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SvcWarrantyPeriodModule],
    })
      .overrideProvider(MssqlService)
      .useValue({ getPool: () => ({}) })
      .compile();

    expect(moduleRef).toBeDefined();
  });

  it('SvcReceptionModule DI 그래프가 해석된다', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SvcReceptionModule],
    })
      .overrideProvider(MssqlService)
      .useValue({ getPool: () => ({}) })
      .compile();

    expect(moduleRef).toBeDefined();
  });

  it('SvcRepairResultModule DI 그래프가 해석된다', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SvcRepairResultModule],
    })
      .overrideProvider(MssqlService)
      .useValue({ getPool: () => ({}) })
      .compile();

    expect(moduleRef).toBeDefined();
  });
});
