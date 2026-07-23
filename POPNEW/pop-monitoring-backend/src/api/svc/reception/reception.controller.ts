import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SvcReceptionService } from './reception.service';

@ApiTags('SVC reception')
@Controller('/api/svc/reception')
export class SvcReceptionController {
  constructor(private readonly service: SvcReceptionService) {}
  @Get()
  list(@Query() query: Record<string, string>) {
    return this.service.list(query ?? {});
  }
}
