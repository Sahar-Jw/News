import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { AnyFilesInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
import { ExportQueryDto } from '../../common/dto/list-query.dto';
import { AuthUser } from '../../common/types';
import { sendExport } from '../../common/utils/export';
import { AuditService } from '../audit/audit.service';
import { BulkIdsDto, BulkStatusDto, ContactApplicantDto, DuplicateFormDto, SaveFormDto, SubmissionsQueryDto, SubmitFormDto, UpdateSubmissionDto } from './forms.dto';
import { permsFor } from './form-pages';
import { FormDefinitionsService } from './form-definitions.service';
import { FormExportService } from './form-export.service';
import { FormIntakeService } from './form-intake.service';
import { FormSubmissionsService } from './form-submissions.service';

@Controller('admin/forms')
export class FormsAdminController {
  constructor(
    private readonly definitions: FormDefinitionsService,
    private readonly requests: FormSubmissionsService,
    private readonly exports: FormExportService,
    private readonly audit: AuditService,
  ) {}

  // ---- form definitions
  @Get()
  @Permissions('forms.read')
  list() {
    return this.definitions.list();
  }

  @Post()
  @Permissions('forms.create')
  create(@Body() dto: SaveFormDto, @CurrentUser() u: AuthUser) {
    return this.definitions.create(dto, u);
  }

  // ---- submissions (declared before :id so "submissions" is never read as an id)
  /** the forms (statuses, categories, titles) behind a page's Requests table: only those of the pages the person manages */
  @Get('for-requests')
  @Permissions(...permsFor('read'))
  forRequests(@Query('slugs') slugs: string | undefined, @CurrentUser() u: AuthUser) {
    return this.definitions.forRequests(u, slugs);
  }

  @Get('unread')
  @Permissions(...permsFor('read'))
  unread(@CurrentUser() u: AuthUser) {
    return this.requests.unread(u);
  }

  @Get('submissions')
  @Permissions(...permsFor('read'))
  submissions(@Query() q: SubmissionsQueryDto, @CurrentUser() u: AuthUser) {
    return this.requests.listSubmissions(q, u);
  }

  @Get('submissions/export')
  @Permissions(...permsFor('export'))
  async export(@Query() q: SubmissionsQueryDto, @Query() ex: ExportQueryDto, @Res() res: Response, @CurrentUser() u: AuthUser) {
    const ar = ex.lang !== 'en';
    const { rows, columns } = await this.exports.exportRows(q, u, ar);
    await this.audit.logExport(u, { category: 'forms', entityType: 'form_submissions', format: ex.format ?? 'xlsx', rowCount: rows.length, columns: columns.map((c) => c.key) });
    return sendExport(res, ex.format ?? 'xlsx', 'form-submissions', columns, rows, ar);
  }

  @Post('submissions/bulk-update')
  @HttpCode(200)
  @Permissions(...permsFor('update'))
  bulkUpdate(@Body() dto: BulkStatusDto, @CurrentUser() u: AuthUser) {
    return this.requests.bulkUpdate(dto.ids, { status: dto.status, category: dto.category }, u);
  }

  @Post('submissions/bulk-delete')
  @HttpCode(200)
  @Permissions(...permsFor('delete'))
  bulkDelete(@Body() dto: BulkIdsDto, @CurrentUser() u: AuthUser) {
    return this.requests.bulkRemove(dto.ids, u);
  }

  @Get('submissions/:id')
  @Permissions(...permsFor('read'))
  one(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.requests.oneSubmission(id, u);
  }

  @Patch('submissions/:id')
  @Permissions(...permsFor('update'))
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSubmissionDto, @CurrentUser() u: AuthUser) {
    return this.requests.updateSubmission(id, dto, u);
  }

  @Post('submissions/:id/contact')
  @HttpCode(200)
  @Permissions(...permsFor('contact'))
  contact(@Param('id', ParseIntPipe) id: number, @Body() dto: ContactApplicantDto, @CurrentUser() u: AuthUser) {
    return this.requests.contact(id, dto, u);
  }

  @Post('submissions/:id/anonymize')
  @HttpCode(200)
  @Permissions(...permsFor('delete'))
  anonymize(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.requests.anonymize(id, u);
  }

  @Delete('submissions/:id')
  @Permissions(...permsFor('delete'))
  removeSubmission(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.requests.bulkRemove([id], u);
  }

  // ---- one form
  @Get(':id')
  @Permissions('forms.read')
  get(@Param('id', ParseIntPipe) id: number) {
    return this.definitions.one(id);
  }

  @Patch(':id')
  @Permissions('forms.update')
  edit(@Param('id', ParseIntPipe) id: number, @Body() dto: SaveFormDto, @CurrentUser() u: AuthUser) {
    return this.definitions.update(id, dto, u);
  }

  @Post(':id/duplicate')
  @HttpCode(200)
  @Permissions('forms.create')
  duplicate(@Param('id', ParseIntPipe) id: number, @Body() dto: DuplicateFormDto, @CurrentUser() u: AuthUser) {
    return this.definitions.duplicate(id, dto.slug, u);
  }

  @Delete(':id')
  @Permissions('forms.delete')
  remove(@Param('id', ParseIntPipe) id: number, @Query('deleteSubmissions') del: string | undefined, @CurrentUser() u: AuthUser) {
    return this.definitions.remove(id, del === 'true', u);
  }
}

@Controller('public/forms')
export class FormsPublicController {
  constructor(private readonly intake: FormIntakeService) {}

  @Public()
  @Get()
  list(@Query('lang') lang?: string) {
    return this.intake.publicList(lang === 'en' ? 'en' : 'ar');
  }

  @Public()
  @Get(':slug')
  one(@Param('slug') slug: string) {
    return this.intake.publicOne(slug);
  }

  // 20 submissions / 10 minutes / IP (a class registering on one Wi-Fi must not be blocked); every file field of the form arrives as f_<fieldKey>
  @Public()
  @Throttle({ default: { limit: 20, ttl: 600_000 } })
  @Post(':slug/submit')
  @UseInterceptors(AnyFilesInterceptor({ storage: memoryStorage(), defParamCharset: 'utf8', limits: { fileSize: 10 * 1024 * 1024, files: 60, fieldSize: 512 * 1024, fields: 10 } }))
  submit(@Param('slug') slug: string, @Body() dto: SubmitFormDto, @UploadedFiles() files: Express.Multer.File[] | undefined) {
    return this.intake.submit(slug, dto, files ?? []);
  }
}
