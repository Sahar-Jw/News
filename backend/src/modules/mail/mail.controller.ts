import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { IsEmail, MaxLength } from 'class-validator';
import { PERM } from '../../common/constants';
import { CurrentUser, Permissions } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { AuditService } from '../audit/audit.service';
import { MailService } from './mail.service';

class MailTestDto {
  @IsEmail() @MaxLength(190) to: string;
}

/** Admin check of the mail set-up: what is configured, and a real test message with the exact error when it fails. */
@Controller('admin/mail')
export class MailController {
  constructor(private readonly mail: MailService, private readonly audit: AuditService) {}

  @Get('status')
  @Permissions(PERM.SETTINGS_READ)
  status() {
    return this.mail.status();
  }

  @Post('test')
  @HttpCode(200)
  @Permissions(PERM.SETTINGS_UPDATE)
  async test(@Body() dto: MailTestDto, @CurrentUser() u: AuthUser) {
    const to = dto.to.trim();
    const res = await this.mail.test(to);
    await this.audit.log({
      category: 'mail',
      action: 'mail.test',
      description: res.ok ? `رسالة اختبار بريد أُرسلت إلى ${to}` : `رسالة اختبار بريد فشلت (${to})`,
      actorId: u.id,
      details: { to, ok: res.ok, code: res.code ?? null },
    });
    return res;
  }
}
