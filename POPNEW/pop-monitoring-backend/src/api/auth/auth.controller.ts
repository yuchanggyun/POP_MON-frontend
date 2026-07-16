import { Body, Controller, Post } from '@nestjs/common';
import { AuthService, VerifyResult } from './auth.service';

// ⚠ raw 반환만. 전역 ResponseInterceptor가 { success, data, meta }로 래핑.
@Controller('/api/auth')
export class AuthController {
  constructor(private readonly service: AuthService) {}

  @Post('/verify')
  verify(@Body() body: { userId?: string; password?: string }): Promise<VerifyResult> {
    return this.service.verify((body?.userId ?? '').trim(), body?.password ?? '');
  }
}
