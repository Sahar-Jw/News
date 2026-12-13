import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { perRequest, uploadLimits } from '../../common/upload-limits';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { MAX_IMAGE_BYTES, PERM } from '../../common/constants';
import { CurrentUser, Permissions, Public } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { BulkDeleteDto } from '../news/news.dto';
import { LinkNewsDto } from '../committees/committees.dto';
import { BoardAdminQueryDto, CreateBoardMemberDto, ReorderBoardDto, UpdateBoardMemberDto } from './board.dto';
import { BoardService } from './board.service';

/** one picture in the multipart field "photo" */
const upload = () => FileInterceptor('photo', { storage: memoryStorage(), defParamCharset: 'utf8', limits: perRequest(() => ({ fileSize: uploadLimits.imageBytes, files: 1, fieldSize: 2 * 1024 * 1024 })) });

@Controller('admin/board')
export class BoardAdminController {
  constructor(private readonly service: BoardService) {}

  @Get()
  @Permissions(PERM.BOARD_READ)
  list(@Query() q: BoardAdminQueryDto) {
    return this.service.list(q);
  }

  /** the committees (Committees & sectors) a person belongs to, by name: shown in the add / edit window */
  @Get('committees-of')
  @Permissions(PERM.BOARD_READ)
  committeesOf(@Query('nameAr') nameAr?: string, @Query('nameEn') nameEn?: string) {
    return this.service.committeesOf(nameAr, nameEn);
  }

  /** one member with all his fields (the public page opens its edit window from here) */
  @Get(':id')
  @Permissions(PERM.BOARD_READ)
  getOne(@Param('id', ParseIntPipe) id: number) {
    return this.service.getOne(id);
  }

  @Post()
  @Permissions(PERM.BOARD_CREATE)
  @UseInterceptors(upload())
  create(@Body() dto: CreateBoardMemberDto, @UploadedFile() photo: Express.Multer.File | undefined, @CurrentUser() u: AuthUser) {
    return this.service.create(dto, photo, u);
  }

  /** the order the members show in, inside each position (declared before ":id") */
  @Put('order')
  @Permissions(PERM.BOARD_UPDATE)
  reorder(@Body() dto: ReorderBoardDto, @CurrentUser() u: AuthUser) {
    return this.service.reorder(dto.ids, u);
  }

  @Post('bulk-delete')
  @Permissions(PERM.BOARD_DELETE)
  bulkDelete(@Body() dto: BulkDeleteDto, @CurrentUser() u: AuthUser) {
    return this.service.bulkRemove(dto.ids, u);
  }

  @Get(':id/news')
  @Permissions(PERM.BOARD_READ)
  linkedNews(@Param('id', ParseIntPipe) id: number) {
    return this.service.linkedNews(id);
  }

  @Get(':id/news-search')
  @Permissions(PERM.BOARD_UPDATE)
  searchNews(@Param('id', ParseIntPipe) id: number, @Query('q') q?: string) {
    return this.service.searchNews(id, q ?? '');
  }

  @Post(':id/news')
  @Permissions(PERM.BOARD_UPDATE)
  linkNews(@Param('id', ParseIntPipe) id: number, @Body() dto: LinkNewsDto, @CurrentUser() u: AuthUser) {
    return this.service.linkNews(id, dto.newsIds, u);
  }

  @Post(':id/news/unlink')
  @Permissions(PERM.BOARD_UPDATE)
  unlinkNews(@Param('id', ParseIntPipe) id: number, @Body() dto: LinkNewsDto, @CurrentUser() u: AuthUser) {
    return this.service.unlinkNews(id, dto.newsIds, u);
  }

  @Patch(':id')
  @Permissions(PERM.BOARD_UPDATE)
  @UseInterceptors(upload())
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBoardMemberDto, @UploadedFile() photo: Express.Multer.File | undefined, @CurrentUser() u: AuthUser) {
    return this.service.update(id, dto, photo, u);
  }

  @Delete(':id')
  @Permissions(PERM.BOARD_DELETE)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    return this.service.remove(id, u);
  }
}

@Controller('public/board')
export class BoardPublicController {
  constructor(private readonly service: BoardService) {}

  @Public()
  @Get()
  list(@Query('lang') lang?: string) {
    return this.service.publicList(lang === 'en' ? 'en' : 'ar');
  }

  @Public()
  @Get(':id')
  one(@Param('id', ParseIntPipe) id: number, @Query('lang') lang?: string) {
    return this.service.publicOne(id, lang === 'en' ? 'en' : 'ar');
  }
}
