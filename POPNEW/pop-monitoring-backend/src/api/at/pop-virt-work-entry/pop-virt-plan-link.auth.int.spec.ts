import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { createHmac } from 'crypto';
import { PopVirtWorkEntryController } from './pop-virt-work-entry.controller';
import { PopVirtWorkEntryService } from './pop-virt-work-entry.service';

// 컨트롤러 + mock 서비스만 부팅(DB/타 세션 모듈 무접촉) — Guard 인증 배선만 검증.
const SECRET = 'test-secret-int';
function cookie(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', SECRET).update(body).digest('base64url');
  return `pop_sess=${body}.${sig}`;
}
const okBody = {
  virtOrderSeq: 10,
  itemSeq: 820667,
  prodQty: 1,
  srtDate: '20260722',
  endDate: '20260722',
};

describe('link-execute 인증 (int)', () => {
  let app: INestApplication;
  const spy = jest.fn().mockResolvedValue({
    ok: true,
    prodPlanNo: 'X',
    prodPlanSeq: 1,
    popProcSeq: 1,
    transferred: 1,
  });
  beforeAll(async () => {
    process.env.POPNEW_SESSION_SECRET = SECRET;
    const mod = await Test.createTestingModule({
      controllers: [PopVirtWorkEntryController],
      providers: [
        { provide: PopVirtWorkEntryService, useValue: { linkExecute: spy } },
      ],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it('쿠키 없음 → 401', () =>
    request(app.getHttpServer())
      .post('/api/at/pop-virt-work-entry/link-execute')
      .send(okBody)
      .expect(401));

  it('유효 쿠키 → service.linkExecute(dto, 세션userSeq) 호출', async () => {
    await request(app.getHttpServer())
      .post('/api/at/pop-virt-work-entry/link-execute')
      .set('Cookie', cookie({ userSeq: 777, userName: 'a', userType: null, empSeq: 0 }))
      .send(okBody)
      .expect((res) => {
        if (![200, 201].includes(res.status))
          throw new Error('status ' + res.status);
      });
    expect(spy).toHaveBeenCalledWith(
      expect.objectContaining({ virtOrderSeq: 10 }),
      777,
    );
  });
});
