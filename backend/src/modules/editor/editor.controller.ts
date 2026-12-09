import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { NEWS_CREATE_PERMISSIONS, NEWS_UPDATE_PERMISSIONS, PERM } from '../../common/constants';
import { CurrentUser, Permissions } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { AuditService } from '../audit/audit.service';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileStorageService } from '../files/file-storage.service';

/** one picture in the multipart field "upload" (the name the rich text editor sends) */
const upload = () => FileInterceptor('upload', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1, fieldSize: 1024 })) });

/**
 * Pictures placed INSIDE a rich text (news body, page text, women committee news ...). The editor uploads the picture here the moment
 * it is dropped / pasted / chosen, and gets its address back to put in the text. Same checks and compression as every other picture.
 * Allowed for anyone who can write one of the texts that use the rich editor.
 */
@Controller('admin/editor-images')
export class EditorImagesController {
  constructor(private readonly storage: FileStorageService, private readonly audit: AuditService) {}

  @Post()
  @Permissions(...NEWS_CREATE_PERMISSIONS, ...NEWS_UPDATE_PERMISSIONS, PERM.PAGES_UPDATE, PERM.COMMITTEES_CREATE, PERM.COMMITTEES_UPDATE)
  @UseInterceptors(upload())
  async create(@UploadedFile() file: Express.Multer.File | undefined, @CurrentUser() u: AuthUser) {
    if (!file) throw new BadRequestException('لم يُرسل أي ملف');
    const rel = await this.storage.saveImage(file, 'news');
    await this.audit.log({ category: 'files', action: 'create', description: 'رفع صورة داخل نص منسّق', actorId: u.id, entityType: 'editor_images', details: { path: rel } });
    return { url: this.storage.url(rel) };
  }
}
