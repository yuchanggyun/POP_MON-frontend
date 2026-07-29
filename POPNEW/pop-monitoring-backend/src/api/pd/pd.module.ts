import { Module } from '@nestjs/common';
import { PdBaseProcessModule } from './base-process/pd-base-process.module';
import { PdBomModule } from './bom/pd-bom.module';
import { PdRouModule } from './rou/pd-rou.module';
import { PdProcTypeModule } from './proc-type/pd-proc-type.module';

/**
 * PD — 생산모듈 제뉴인 원본 화면 웹 전환 네임스페이스 (`/api/pd/*`).
 *
 * `/api/pop/*`(POP 전용 EVDM 변형 화면)와 의도적으로 분리한다.
 * 이름이 비슷해도 PgmSeq·테이블·SP가 전부 다른 별개 프로그램이기 때문이다.
 *   예) 공정명등록: 원본 3590 `_TPDBaseProcess` vs POP 2003570 `EVDM_TPDPOPBaseProcess`
 *
 * 전환 대상 43화면 목록: vault 20260728_생산모듈-BOM공정등록-웹전환/전환대상목록-확정판-43화면.md
 */
@Module({
  imports: [PdBaseProcessModule, PdBomModule, PdRouModule, PdProcTypeModule],
})
export class PdModule {}
