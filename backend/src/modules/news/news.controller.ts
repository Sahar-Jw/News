import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { randomBytes } from 'crypto';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { HARD_PDFS_PER_UPLOAD, MAX_FILES_PER_UPLOAD, MAX_PDFS_PER_RECORD, MAX_PDF_BYTES, PERM, NEWS_ANY_PERMISSIONS, NEWS_CREATE_PERMISSIONS, NEWS_DELETE_PERMISSIONS, NEWS_READ_PERMISSIONS, NEWS_UPDATE_PERMISSIONS } from '../../common/constants';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
import { ExportQueryDto } from '../../common/dto/list-query.dto';
import { AuthRequest, AuthUser } from '../../common/types';
import { ExportColumn, pickColumns, sendExport } from '../../common/utils/export';
import { BulkDeleteDto, CreateNewsDto, LangQueryDto, NewsAdminQueryDto, PublicNewsQueryDto, SearchQueryDto, UpdateNewsDto } from './news.dto';
import { NewsPublicService } from './news-public.service';
import { renderSharePage } from './news-share';
import { NewsService } from './news.service';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../settings/settings.service';

type Uploads = { images?: Express.Multer.File[]; pdf?: Express.Multer.File[] };

/** Fields: "images" (up to 20) and "pdf" (up to 10). The per-file limit is the PDF one; images are re-checked against their own 5 MB limit in FileStorageService. */
const upload = () =>
  FileFieldsInterceptor(
    [
      { name: 'images', maxCount: MAX_FILES_PER_UPLOAD },
      { name: 'pdf', maxCount: HARD_PDFS_PER_UPLOAD },
    ],
    { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.maxBytes, files: MAX_FILES_PER_UPLOAD + HARD_PDFS_PER_UPLOAD, fieldSize: 2 * 1024 * 1024 })) },
  );

const cols = (ar: boolean): ExportColumn[] => [
  { key: 'id', label: '#', value: (r) => r.id },
  { key: 'title', label: ar ? 'العنوان' : 'Title', value: (r) => r.title },
  { key: 'subject', label: ar ? 'الموضوع' : 'Subject', value: (r) => r.subject },
  { key: 'mainCategory', label: ar ? 'الفئة الرئيسية' : 'Main category', value: (r) => r.mainCategory },
  { key: 'subcategory', label: ar ? 'الفئة الفرعية' : 'Subcategory', value: (r) => r.subcategory },
  { key: 'topics', label: ar ? 'المواضيع' : 'Topics', value: (r) => r.topics },
  { key: 'publishAt', label: ar ? 'تاريخ النشر' : 'Publish date', value: (r) => r.publishAt },
  { key: 'viewCount', label: ar ? 'المشاهدات' : 'Views', value: (r) => r.viewCount },
  { key: 'status', label: ar ? 'الحالة' : 'Status', value: (r) => r.status },
  { key: 'language', label: ar ? 'اللغة' : 'Language', value: (r) => r.language },
  { key: 'visibility', label: ar ? 'الظهور' : 'Visibility', value: (r) => r.visibility },
];

@Controller('admin/news')
export class NewsAdminController {
  constructor(
    private readonly service: NewsService,
    private readonly audit: AuditService,
  ) {}

  // Route guards only check "holds ANY permission of this action"; the service then checks the exact kind
  // (regular news / each special section), so one permission never opens another section.
  @Get()
  @Permissions(...NEWS_READ_PERMISSIONS)
  list(@Query() q: NewsAdminQueryDto, @CurrentUser() u: AuthUser) {
    return this.service.list(q, u);
  }

  @Get('categories')
  @Permissions(...NEWS_ANY_PERMISSIONS)
  categories(@Query() q: LangQueryDto) {
    return this.service.categories(q.lang);
  }

  @Get('export')
  @Permissions(PERM.NEWS_EXPORT)
  async export(@Query() q: NewsAdminQueryDto, @Query() ex: ExportQueryDto, @Res() res: Response, @CurrentUser() u: AuthUser) {
    const ar = ex.lang !== 'en';
    const columns = pickColumns(cols(ar), ex.columns);
    const rows = await this.service.listAllForExport(q, u);
    await this.audit.logExport(u, { category: 'news', entityType: 'news', format: ex.format, rowCount: rows.length, columns: columns.map((c) => c.key) });
    return sendExport(res, ex.format, 'news', columns, rows, ar);
  }

  @Post('bulk-delete')
  @HttpCode(200)
  @Permissions(...NEWS_DELETE_PERMISSIONS)
  bulkDelete(@Body() dto: BulkDeleteDto, @CurrentUser() u: AuthUser) {
    return this.service.removeMany(dto.ids, u);
  }

  /** multipart/form-data (fields "images" up to 20 files, "pdf" one file) or plain JSON. */
  @Post()
  // any create permission gets in; the service then requires the one for the chosen section
  @Permissions(...NEWS_CREATE_PERMISSIONS)
  @UseInterceptors(upload())
  create(@Body() dto: CreateNewsDto, @UploadedFiles() files: Uploads, @CurrentUser() u: AuthUser) {
    return this.service.create(dto, files?.images ?? [], u, files?.pdf ?? []);
  }

  @Get(':id')
  @Permissions(...NEWS_READ_PERMISSIONS)
  get(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.service.get(id, u);
  }

  @Patch(':id')
  @Permissions(...NEWS_UPDATE_PERMISSIONS)
  @UseInterceptors(upload())
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateNewsDto, @UploadedFiles() files: Uploads, @CurrentUser() u: AuthUser) {
    return this.service.update(id, dto, files?.images ?? [], u, files?.pdf ?? []);
  }

  @Delete(':id')
  @Permissions(...NEWS_DELETE_PERMISSIONS)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.service.removeMany([id], u);
  }
}

@Public()
@Controller('public')
export class NewsPublicController {
  constructor(
    private readonly service: NewsPublicService,
    private readonly settings: SettingsService,
  ) {}

  /** Lightweight site-wide settings (branding, contact, social, hero, section order, labels, pages). */
  @Get('settings')
  siteSettings() {
    return this.settings.publicMap();
  }

  private viewer(req: AuthRequest) {
    return { authenticated: !!req.user };
  }

  @Get('home')
  home(@Query() q: LangQueryDto, @Req() req: AuthRequest) {
    return this.service.home(q.lang, this.viewer(req));
  }

  @Get('news')
  list(@Query() q: PublicNewsQueryDto, @Req() req: AuthRequest) {
    return this.service.list(q, this.viewer(req));
  }

  @Get('news/:id')
  detail(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest) {
    return this.service.detail(id, this.viewer(req), req.ip ?? '', String(req.headers['user-agent'] ?? ''));
  }

  /** What the share buttons link to: Open Graph preview for crawlers, instant redirect to the article for people. */
  @Get('news/:id/share')
  async share(@Param('id', ParseIntPipe) id: number, @Req() req: AuthRequest, @Res() res: Response) {
    const origin = `${req.protocol}://${req.get('host')}`;
    const d = await this.service.shareData(id, origin);
    const front = (process.env.FRONTEND_URL || (process.env.CORS_ORIGINS ?? '').split(',')[0] || '').trim().replace(/\/+$/, '');
    const nonce = randomBytes(16).toString('base64');
    const html = renderSharePage({ ...d, shareUrl: `${origin}${req.originalUrl.split('?')[0]}`, target: `${front}/${d.lang}/news/${id}/`, nonce });
    res
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        // helmet's default CSP forbids inline scripts; allow only this page's own redirect script
        'Content-Security-Policy': `default-src 'none'; img-src * data:; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'`,
      })
      .send(html);
  }

  @Get('categories')
  categories(@Query() q: LangQueryDto, @Req() req: AuthRequest) {
    return this.service.categories(q.lang, this.viewer(req));
  }

  @Get('search')
  search(@Query() q: SearchQueryDto, @Req() req: AuthRequest) {
    return this.service.search(q, this.viewer(req));
  }

  @Get('sections/:code')
  section(@Param('code') code: string, @Query() q: LangQueryDto, @Req() req: AuthRequest) {
    return this.service.section(code, q.lang, this.viewer(req));
  }
}
