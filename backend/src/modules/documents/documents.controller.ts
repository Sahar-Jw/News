import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { MAX_FILES_PER_UPLOAD, MAX_PDF_BYTES, PERM } from '../../common/constants';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { BulkDeleteDto } from '../news/news.dto';
import { CreateDocumentDto, DocumentsAdminQueryDto, PublicDocumentsQueryDto, UpdateDocumentDto } from './documents.dto';
import { DocumentsService } from './documents.service';

/** an optional PDF in the field "file" and optional pictures in the field "images" (a record needs at least one of them) */
const upload = () => FileFieldsInterceptor([{ name: 'file', maxCount: 1 }, { name: 'images', maxCount: MAX_FILES_PER_UPLOAD }], {
  storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.maxBytes, files: MAX_FILES_PER_UPLOAD + 1, fieldSize: 2 * 1024 * 1024 })),
});
export type DocUploads = { file?: Express.Multer.File[]; images?: Express.Multer.File[] };

@Controller('admin/documents')
export class DocumentsAdminController {
  constructor(private readonly service: DocumentsService) {}

  @Get()
  @Permissions(PERM.DOCUMENTS_READ)
  list(@Query() q: DocumentsAdminQueryDto) {
    return this.service.list(q);
  }

  @Get(':id')
  @Permissions(PERM.DOCUMENTS_READ)
  one(@Param('id', ParseIntPipe) id: number) {
    return this.service.adminOne(id);
  }

  @Post()
  @Permissions(PERM.DOCUMENTS_CREATE)
  @UseInterceptors(upload())
  create(@Body() dto: CreateDocumentDto, @UploadedFiles() files: DocUploads, @CurrentUser() u: AuthUser) {
    return this.service.create(dto, files, u);
  }

  @Post('bulk-delete')
  @Permissions(PERM.DOCUMENTS_DELETE)
  bulkDelete(@Body() dto: BulkDeleteDto, @CurrentUser() u: AuthUser) {
    return this.service.bulkRemove(dto.ids, u);
  }

  @Patch(':id')
  @Permissions(PERM.DOCUMENTS_UPDATE)
  @UseInterceptors(upload())
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDocumentDto, @UploadedFiles() files: DocUploads, @CurrentUser() u: AuthUser) {
    return this.service.update(id, dto, files, u);
  }

  @Delete(':id')
  @Permissions(PERM.DOCUMENTS_DELETE)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.service.remove(id, u);
  }
}

@Controller('public/documents')
export class DocumentsPublicController {
  constructor(private readonly service: DocumentsService) {}

  @Public()
  @Get()
  list(@Query() q: PublicDocumentsQueryDto) {
    return this.service.publicList(q);
  }

  @Public()
  @Get('years')
  years(@Query('kind') kind?: string, @Query('scope') scope?: string, @Query('kinds') kinds?: string) {
    return this.service.publicYears(kind, scope === 'official' ? 'official' : undefined, kinds);
  }

  @Public()
  @Get('counts')
  counts() {
    return this.service.publicCounts();
  }

  @Public()
  @Get('issuers')
  issuers(@Query('lang') lang?: string, @Query('kind') kind?: string, @Query('scope') scope?: string) {
    return this.service.publicIssuers(lang === 'en' ? 'en' : 'ar', kind, scope === 'official' ? 'official' : undefined);
  }

  @Public()
  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number, @Query('lang') lang?: string) {
    return this.service.publicOne(id, lang === 'en' ? 'en' : 'ar');
  }
}
