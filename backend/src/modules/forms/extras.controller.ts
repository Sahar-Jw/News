import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Put, Query, UploadedFile, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileStorageService } from '../files/file-storage.service';
import { InjectRepository } from '@nestjs/typeorm';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { In, Repository } from 'typeorm';
import { PERM } from '../../common/constants';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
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
/** row of admin_form_values that keeps how a window's inputs are shown: hidden, renamed, required (built-in ones) and their order */
const RULES = '_rules';
const idList = (ids?: string) => String(ids ?? '').split(',').filter((x) => x && !x.startsWith('_')).slice(0, 200);

const upload = () => FileInterceptor('file', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1, fieldSize: 1024 })) });
/** public folder: what is attached here is shown with the record */
const FOLDER = 'documents';

class SaveRulesDto {
  @IsObject() rules: Record<string, unknown>;
}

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
    private readonly storage: FileStorageService,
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
    const at = (recordId: string) => this.values.findOne({ where: { slug: `admin-${key}`, recordId } });
    const row = record && !record.startsWith('_') ? await at(String(record)) : null;
    return { fields, values: row?.data ?? {}, rules: (await at(RULES))?.data ?? {} };
  }

  /** the added values of a page of records, for the dashboard tables */
  @Get(':key/records')
  @Permissions(...ALL)
  async records(@Param('key') key: string, @Query('ids') ids: string | undefined, @CurrentUser() u: AuthUser) {
    const fields = await this.fieldsOf(key, u);
    const list = idList(ids);
    const rows = fields.length && list.length ? await this.values.find({ where: { slug: `admin-${key}`, recordId: In(list) } }) : [];
    return { fields, records: Object.fromEntries(rows.map((r) => [r.recordId, r.data])) };
  }

  @Post(':key/file')
  @Permissions(...ALL)
  @UseInterceptors(upload())
  async file(@Param('key') key: string, @UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() u: AuthUser) {
    await this.fieldsOf(key, u);
    if (!file) throw new BadRequestException('لم يُرسل أي ملف');
    const isPdf = file.buffer.subarray(0, 5).toString() === '%PDF-';
    const rel = isPdf ? await this.storage.savePdf(file, FOLDER)
      : this.storage.detectDocument(file.buffer, file.originalname) ? await this.storage.saveDocument(file, FOLDER)
      : await this.storage.saveImage(file, FOLDER);
    return { url: this.storage.url(rel) };
  }

  @Put(':key/rules')
  @Permissions(PERM.FORMS_UPDATE)
  async rules(@Param('key') key: string, @Body() dto: SaveRulesDto) {
    if (!Object.prototype.hasOwnProperty.call(EXTRA_FORMS, key)) throw new NotFoundException('النموذج غير موجود');
    const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 120) : undefined);
    const data = Object.fromEntries(Object.entries(dto.rules).slice(0, 200).map(([id, r]: [string, any]) => [id.slice(0, 120), { hidden: r?.hidden === true, required: r?.required === true, order: Number.isInteger(r?.order) && r.order > 0 && r.order < 1000 ? r.order : undefined, ar: text(r?.ar), en: text(r?.en) }]));
    await this.values.save({ slug: `admin-${key}`, recordId: RULES, data });
    return { saved: true };
  }

  @Put(':key')
  @Permissions(...ALL)
  async save(@Param('key') key: string, @Body() dto: SaveExtrasDto, @CurrentUser() u: AuthUser) {
    const fields = await this.fieldsOf(key, u);
    const { answers, errors } = checkAnswers(fields, dto.values);
    // a file input holds the address the upload above returned
    const prefix = String(this.storage.url(`${FOLDER}/x`)).slice(0, -1);
    for (const x of fields.filter((d) => d.type === 'file')) {
      const v = dto.values[x.key];
      if (typeof v === 'string' && v.startsWith(prefix) && !v.includes('..')) answers[x.key] = v;
      else if (x.required && !x.showIf) errors[x.key] = `الحقل "${x.labelAr}" مطلوب`;
    }
    if (Object.keys(errors).length) throw fieldsFail(errors);
    if (dto.recordId?.startsWith('_')) throw new BadRequestException('معرّف غير صالح');
    if (dto.recordId && fields.length) await this.values.save({ slug: `admin-${key}`, recordId: dto.recordId, data: answers });
    return { saved: !!dto.recordId };
  }
}

/** the added values shown on the website; inputs marked "sensitive" stay in the dashboard (attached files are meant to be shown) */
@Controller('public/form-extras')
export class FormExtrasPublicController {
  constructor(
    @InjectRepository(FormDefinition) private readonly forms: Repository<FormDefinition>,
    @InjectRepository(AdminFormValue) private readonly values: Repository<AdminFormValue>,
  ) {}

  @Public()
  @Get(':key')
  async records(@Param('key') key: string, @Query('ids') ids?: string) {
    const form = Object.prototype.hasOwnProperty.call(EXTRA_FORMS, key) ? await this.forms.findOne({ where: { slug: `admin-${key}` } }) : null;
    const fields = (form?.fields ?? []).filter((f) => !f.sensitive || f.type === 'file');
    const list = idList(ids);
    const rows = fields.length && list.length ? await this.values.find({ where: { slug: `admin-${key}`, recordId: In(list) } }) : [];
    return { fields, records: Object.fromEntries(rows.map((r) => [r.recordId, Object.fromEntries(fields.map((f) => [f.key, r.data[f.key]]))])) };
  }
}
