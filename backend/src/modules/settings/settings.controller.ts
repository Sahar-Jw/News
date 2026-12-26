import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UploadedFile, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { MAX_IMAGE_BYTES, PERM } from '../../common/constants';
import { CurrentUser, Permissions } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { SaveShortcutsDto, SaveHeroButtonsDto, SettingsListQueryDto, UpdateSettingDto, WomenHeroOrderDto, WomenHeroSecondsDto, WomenHeroSlideDto } from './settings.dto';
import { SettingsService } from './settings.service';
import { CreateServiceDto, UpdateServiceDto } from '../services/services.dto';
import type { ServiceFiles } from '../services/services.controller';

/** a picture in "image" and a downloadable form in "form", as for the Chamber's services */
const serviceUpload = () => FileFieldsInterceptor([{ name: 'image', maxCount: 1 }, { name: 'form', maxCount: 1 }], { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.maxBytes, files: 2, fieldSize: 2 * 1024 * 1024 })) });

@Controller('admin/settings')
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  @Permissions(PERM.SETTINGS_READ)
  list(@Query() q: SettingsListQueryDto) {
    return this.service.list(q);
  }

  @Get('categories')
  @Permissions(PERM.SETTINGS_READ)
  categories() {
    return this.service.categories();
  }

  /** Home quick links: what is saved and the pages that can be chosen (both titles come with each page). */
  @Get('shortcuts')
  @Permissions(PERM.SETTINGS_READ)
  shortcuts() {
    return this.service.shortcuts();
  }

  @Put('shortcuts')
  @Permissions(PERM.SETTINGS_UPDATE)
  saveShortcuts(@Body() dto: SaveShortcutsDto, @CurrentUser() u: AuthUser) {
    return this.service.saveShortcuts(dto.urls, u);
  }

  /** The site's pages as a pick-list (menu pages and a few fixed ones) for any editor that needs to link to a page; any signed-in user. */
  @Get('page-options')
  pageOptions() {
    return this.service.pageOptions();
  }

  /** Home hero: the button of each slide (page from the page list + its text). */
  @Get('hero-buttons')
  @Permissions(PERM.SETTINGS_READ)
  heroButtons() {
    return this.service.heroButtons();
  }

  @Put('hero-buttons')
  @Permissions(PERM.SETTINGS_UPDATE)
  saveHeroButtons(@Body() dto: SaveHeroButtonsDto, @CurrentUser() u: AuthUser) {
    return this.service.saveHeroButtons(dto.items, u);
  }

  /** Women page hero: the extra picture slides. */
  @Get('women-hero')
  @Permissions(PERM.SETTINGS_READ)
  womenHero() {
    return this.service.womenHero();
  }

  @Post('women-hero')
  @Permissions(PERM.SETTINGS_UPDATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1 })) }))
  addWomenSlide(@Body() dto: WomenHeroSlideDto, @UploadedFile() file: Express.Multer.File, @CurrentUser() u: AuthUser) {
    return this.service.saveWomenSlide(null, dto, file, u);
  }

  @Put('women-hero/order')
  @Permissions(PERM.SETTINGS_UPDATE)
  orderWomenSlides(@Body() dto: WomenHeroOrderDto, @CurrentUser() u: AuthUser) {
    return this.service.orderWomenSlides(dto.ids, u);
  }

  @Put('women-hero/seconds')
  @Permissions(PERM.SETTINGS_UPDATE)
  womenHeroSeconds(@Body() dto: WomenHeroSecondsDto, @CurrentUser() u: AuthUser) {
    return this.service.womenHeroSeconds(dto.seconds, u);
  }

  @Patch('women-hero/:slideId')
  @Permissions(PERM.SETTINGS_UPDATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1 })) }))
  editWomenSlide(@Param('slideId') slideId: string, @Body() dto: WomenHeroSlideDto, @UploadedFile() file: Express.Multer.File, @CurrentUser() u: AuthUser) {
    return this.service.saveWomenSlide(slideId, dto, file, u);
  }

  @Delete('women-hero/:slideId')
  @Permissions(PERM.SETTINGS_UPDATE)
  removeWomenSlide(@Param('slideId') slideId: string, @CurrentUser() u: AuthUser) {
    return this.service.removeWomenSlide(slideId, u);
  }

  /** Services of the Women Business Committee's membership page. */
  @Post('women-services')
  @Permissions(PERM.SETTINGS_UPDATE)
  @UseInterceptors(serviceUpload())
  addWomenService(@Body() dto: CreateServiceDto, @UploadedFiles() files: ServiceFiles, @CurrentUser() u: AuthUser) {
    return this.service.saveWomenService(null, dto, files, u);
  }

  @Patch('women-services/:serviceId')
  @Permissions(PERM.SETTINGS_UPDATE)
  @UseInterceptors(serviceUpload())
  editWomenService(@Param('serviceId') serviceId: string, @Body() dto: UpdateServiceDto, @UploadedFiles() files: ServiceFiles, @CurrentUser() u: AuthUser) {
    return this.service.saveWomenService(serviceId, dto, files, u);
  }

  @Patch(':id')
  @Permissions(PERM.SETTINGS_UPDATE)
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSettingDto, @CurrentUser() u: AuthUser) {
    return this.service.update(id, dto.value, u);
  }

  @Post(':id/file')
  @Permissions(PERM.SETTINGS_UPDATE)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1 })) }))
  upload(@Param('id', ParseIntPipe) id: number, @UploadedFile() file: Express.Multer.File, @CurrentUser() u: AuthUser) {
    return this.service.uploadFile(id, file, u);
  }
}
