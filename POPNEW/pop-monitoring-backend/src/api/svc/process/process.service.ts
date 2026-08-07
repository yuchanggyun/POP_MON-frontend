import { Injectable } from '@nestjs/common';
import { ProcessWriteRepository, ProcessWriteInput } from './process.write.repository';

@Injectable()
export class SvcProcessService {
  constructor(private readonly writeRepo: ProcessWriteRepository) {}

  /**
   * 서비스처리 신규 저장 — P5. 원화면 Save 버튼의 6체인·12SP를 단일 트랜잭션으로 EXEC 위임
   * (헤더 Check→ConfirmDelete→Save→ConfirmCreate → 그리드별 Check→Save, 상세는 write repo).
   * 게이트(SVC_WRITE_ENABLED_PROCESS)는 컨트롤러 소관. 범위=신규(WorkingTag='A')만.
   */
  async save(dto: ProcessWriteInput): Promise<{ procSeq: number; procNo: string }> {
    return this.writeRepo.write(dto);
  }
}
