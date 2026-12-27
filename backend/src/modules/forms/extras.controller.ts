import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Put, Query } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { Repository } from 'typeorm';
import { PERM } from '../../common/constants';
import { CurrentUser, Permissions } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { AdminFormValue } from './extras.entity';
import { checkAnswers, fieldsFail } from './field-schema';
import { FormDefinition } from './forms.entity';

/** dashboard window -> who may save it (the same permissions as the record itself) */
const EXTRA_FORMS: Record<string, string[]> = {
  'service': [PERM.SERVICES_CREATE, PERM.SERVICES_UPDATE],
  'course': [PERM.COURSES_CREATE, PERM.COURSES_UPDATE],
  'trainer': [PERM.COURSES_CREATE, PERM.COURSES_UPDATE],
  'incubator-project': [PERM.INCUBATOR_CREATE, PERM.INCUBATOR_UPDATE],
  'g2t-space': [PERM.GET2TRADE_CREATE, PERM.GET2TRADE_UPDATE],
  'g2t-package': [PERM.GET2TRADE_CREATE, PERM.GET2TRADE_UPDATE],
  'doctor': [PERM.SETTINGS_UPDATE],
  'expo-sponsor': [PERM.EXPO_CREATE, PERM.EXPO_UPDATE],
  'expo-session': [PERM.EXPO_CREATE, PERM.EXPO_UPDATE],
  'document': [PERM.DOCUMENTS_CREATE, PERM.DOCUMENTS_UPDATE],
  'decision': [PERM.DOCUMENTS_CREATE, PERM.DOCUMENTS_UPDATE],
  'gallery': [PERM.GALLERY_CREATE, PERM.GALLERY_UPDATE],
  'occasion': [PERM.OCCASIONS_CREATE, PERM.OCCASIONS_UPDATE],
  'board-member': [PERM.BOARD_CREATE, PERM.BOARD_UPDATE],
  'committee': [PERM.COMMITTEES_CREATE, PERM.COMMITTEES_UPDATE],
  'committee-member': [PERM.COMMITTEES_CREATE, PERM.COMMITTEES_UPDATE],
  'committee-activity': [PERM.COMMITTEES_CREATE, PERM.COMMITTEES_UPDATE],
};
const ALL = [...new Set(Object.values(EXTRA_FORMS).flat())];

class SaveExtrasDto {
  @IsObject() values: Record<string, unknown>;
  /** left out: only check the values (before the record itself is saved) */
  @IsOptional() @IsString() @MaxLength(80) recordId?: string;
}

@Controller('admin/form-extras')
export class FormExtrasController {
  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(AdminFormValue) private readonly values: Repository<AdminFormValue>,
  ) {}

  private async fieldsOf(key: string, user: AuthUser) {
    const perms = Object.prototype.hasOwnProperty.call(EXTRA_FORMS, key) ? EXTRA_FORMS[key] : null;
    if (!perms) throw new NotFoundException('النموذج غير موجود');
    if (!perms.some((p) => user.permissions.has(p))) throw new ForbiddenException('ليست لديك صلاحية على هذا النموذج');
    return (await this.forms.findOne({ where: { slug: `admin-${key}` } }))?.fields ?? [];
  }

  @Get(':key')
  @Permissions(...ALL)
  async one(@Param('key') key: string, @Query('record') record: string | undefined, @CurrentUser() u: AuthUser) {
    const fields = await this.fieldsOf(key, u);
    const row = record ? await this.values.findOne({ where: { slug: `admin-${key}`, recordId: String(record) } }) : null;
    return { fields, values: row?.data ?? {} };
  }

  @Put(':key')
  @Permissions(...ALL)
  async save(@Param('key') key: string, @Body() dto: SaveExtrasDto, @CurrentUser() u: AuthUser) {
    const fields = await this.fieldsOf(key, u);
    const { answers, errors } = checkAnswers(fields, dto.values);
    if (Object.keys(errors).length) throw fieldsFail(errors);
    if (dto.recordId && fields.length) await this.values.save({ slug: `admin-${key}`, recordId: dto.recordId, data: answers });
    return { saved: !!dto.recordId };
  }
}
