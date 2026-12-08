import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { MAX_FILES_PER_UPLOAD, MAX_IMAGE_BYTES, PERM } from '../../common/constants';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
import { ExportQueryDto } from '../../common/dto/list-query.dto';
import { AuthUser } from '../../common/types';
import { ExportColumn, pickColumns, sendExport } from '../../common/utils/export';
import { AuditService } from '../audit/audit.service';
import { BulkDeleteDto } from '../news/news.dto';
import { CreateOccasionDto, LinkEventNewsDto, OccasionsAdminQueryDto, OccasionsFeedQueryDto, PublicOccasionsQueryDto, UpdateOccasionDto } from './occasions.dto';
import { OccasionsService } from './occasions.service';

const upload = () => FilesInterceptor('images', MAX_FILES_PER_UPLOAD, { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: MAX_FILES_PER_UPLOAD, fieldSize: 64 * 1024 })) });

const cols = (ar: boolean): ExportColumn[] => [
  { key: 'id', label: '#', value: (r) => r.id },
  { key: 'titleAr', label: ar ? 'العنوان بالعربية' : 'Arabic title', value: (r) => r.titleAr },
  { key: 'titleEn', label: ar ? 'العنوان بالإنجليزية' : 'English title', value: (r) => r.titleEn },
  { key: 'eventDate', label: ar ? 'تاريخ البداية' : 'Start date', value: (r) => r.eventDate },
  { key: 'finishDate', label: ar ? 'تاريخ النهاية' : 'Finish date', value: (r) => r.finishDate },
  { key: 'type', label: ar ? 'النوع' : 'Type', value: (r) => r.type },
  { key: 'startTime', label: ar ? 'وقت البداية' : 'Start time', value: (r) => r.startTime },
  { key: 'endTime', label: ar ? 'وقت النهاية' : 'End time', value: (r) => r.endTime },
  { key: 'audience', label: ar ? 'الفئة المستهدفة' : 'Target audience', value: (r) => (ar ? r.audienceAr : r.audienceEn || r.audienceAr) },
  { key: 'registrationUrl', label: ar ? 'رابط التسجيل' : 'Registration link', value: (r) => r.registrationUrl },
  { key: 'imageCount', label: ar ? 'عدد الصور' : 'Images', value: (r) => r.imageCount },
];

@Controller('admin/occasions')
export class OccasionsAdminController {
  constructor(
    private readonly service: OccasionsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @Permissions(PERM.OCCASIONS_READ)
  list(@Query() q: OccasionsAdminQueryDto) {
    return this.service.list(q, 'all');
  }

  @Get('export')
  @Permissions(PERM.OCCASIONS_EXPORT)
  async export(@Query() q: OccasionsAdminQueryDto, @Query() ex: ExportQueryDto, @Res() res: Response, @CurrentUser() u: AuthUser) {
    const ar = ex.lang !== 'en';
    const picked = pickColumns(cols(ar), ex.columns);
    const all = await this.service.list({ ...q, limit: 'all' }, 'all');
    await this.audit.logExport(u, { category: 'occasions', entityType: 'occasions', format: ex.format, rowCount: all.data.length, columns: picked.map((c) => c.key) });
    return sendExport(res, ex.format, 'occasions', picked, all.data, ar);
  }

  @Post()
  @Permissions(PERM.OCCASIONS_CREATE)
  @UseInterceptors(upload())
  create(@Body() dto: CreateOccasionDto, @UploadedFiles() files: Express.Multer.File[], @CurrentUser() u: AuthUser) {
    return this.service.create(dto, files, u);
  }

  @Post('bulk-delete')
  @Permissions(PERM.OCCASIONS_DELETE)
  bulkDelete(@Body() dto: BulkDeleteDto, @CurrentUser() u: AuthUser) {
    return this.service.bulkRemove(dto.ids, u);
  }

  @Get(':id/news')
  @Permissions(PERM.OCCASIONS_READ)
  linkedNews(@Param('id', ParseIntPipe) id: number) {
    return this.service.linkedNews(id);
  }

  @Get(':id/news-search')
  @Permissions(PERM.OCCASIONS_UPDATE)
  searchNews(@Param('id', ParseIntPipe) id: number, @Query('q') q?: string) {
    return this.service.searchNews(id, q ?? '');
  }

  @Post(':id/news')
  @Permissions(PERM.OCCASIONS_UPDATE)
  linkNews(@Param('id', ParseIntPipe) id: number, @Body() dto: LinkEventNewsDto, @CurrentUser() u: AuthUser) {
    return this.service.linkNews(id, dto.newsIds, dto.kind, u);
  }

  @Post(':id/news/unlink')
  @Permissions(PERM.OCCASIONS_UPDATE)
  unlinkNews(@Param('id', ParseIntPipe) id: number, @Body() dto: LinkEventNewsDto, @CurrentUser() u: AuthUser) {
    return this.service.unlinkNews(id, dto.newsIds, u);
  }

  @Get(':id')
  @Permissions(PERM.OCCASIONS_UPDATE)
  one(@Param('id', ParseIntPipe) id: number) {
    return this.service.one(id);
  }

  @Patch(':id')
  @Permissions(PERM.OCCASIONS_UPDATE)
  @UseInterceptors(upload())
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOccasionDto, @UploadedFiles() files: Express.Multer.File[], @CurrentUser() u: AuthUser) {
    return this.service.update(id, dto, files, u);
  }

  @Delete(':id')
  @Permissions(PERM.OCCASIONS_DELETE)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.service.remove(id, u);
  }
}

@Controller('public/occasions')
export class OccasionsPublicController {
  constructor(private readonly service: OccasionsService) {}

  @Public()
  @Get()
  list(@Query() q: PublicOccasionsQueryDto) {
    return this.service.publicList(q);
  }

  @Public()
  @Get('feed')
  feed(@Query() q: OccasionsFeedQueryDto) {
    return this.service.feed(q);
  }

  @Public()
  @Get('facets')
  facets(@Query('type') type?: string, @Query('lang') lang?: string) {
    return this.service.facets(type === 'exhibition' || type === 'occasion' ? type : undefined, lang === 'en' ? 'en' : 'ar');
  }

  @Public()
  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number, @Query('lang') lang?: string) {
    return this.service.publicOne(id, lang === 'en' ? 'en' : 'ar');
  }
}
