import { BadRequestException, Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { NEWS_CREATE_PERMISSIONS, NEWS_UPDATE_PERMISSIONS, PERM } from '../../common/constants';
import { Permissions } from '../../common/decorators';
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
  constructor(private readonly storage: FileStorageService) {}

  @Post()
  @Permissions(...NEWS_CREATE_PERMISSIONS, ...NEWS_UPDATE_PERMISSIONS, PERM.PAGES_UPDATE, PERM.COMMITTEES_CREATE, PERM.COMMITTEES_UPDATE)
  @UseInterceptors(upload())
  async create(@UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('لم يُرسل أي ملف');
    const rel = await this.storage.saveImage(file, 'news');
    return { url: this.storage.url(rel) };
  }
}
