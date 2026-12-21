import { Controller, Delete, Get, HttpCode, Param, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { CurrentUser, Permissions } from '../../common/decorators';
import { AuthUser } from '../../common/types';
import { BackupService } from './backup.service';

@Controller('admin/backups')
export class BackupController {
  constructor(private readonly service: BackupService) {}

  @Get()
  @Permissions('backups.read')
  async list() {
    return { status: await this.service.status(), data: await this.service.list() };
  }

  @Post()
  @HttpCode(200)
  @Permissions('backups.create')
  create(@CurrentUser() u: AuthUser) {
    return this.service.run('manual', u);
  }

  /** how many ZIP parts a download has (the files are split so each download stays small enough to finish) */
  @Get(':id/plan')
  @Permissions('backups.download')
  plan(@Param('id') id: string, @Query('kind') kind: string) {
    return this.service.plan(id, kind);
  }

  /** db = the restorable .sql only; files = the uploaded files only; all = both (the .sql is in part 1) */
  @Get(':id/:kind')
  @Permissions('backups.download')
  async download(@Param('id') id: string, @Param('kind') kind: string, @Query('part') part: string | undefined, @Res() res: Response, @CurrentUser() u: AuthUser) {
    const { name, stream } = await this.service.zip(id, kind, Number(part) || 1, u);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy()); // the browser gave up: stop reading
    stream.pipe(res);
  }

  @Delete(':id')
  @Permissions('backups.delete')
  remove(@Param('id') id: string, @CurrentUser() u: AuthUser) {
    return this.service.remove(id, u);
  }
}
