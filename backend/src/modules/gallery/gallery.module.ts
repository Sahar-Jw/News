import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { News } from '../news/news.entity';
import { Gallery } from './gallery.entity';
import { GalleryAdminController, GalleryPublicController } from './gallery.controller';
import { GalleryNewsSyncService } from './gallery-news-sync.service';
import { GalleryService } from './gallery.service';

@Module({
  imports: [TypeOrmModule.forFeature([Gallery, News])],
  controllers: [GalleryAdminController, GalleryPublicController],
  providers: [GalleryService, GalleryNewsSyncService],
  exports: [GalleryNewsSyncService],
})
export class GalleryModule {}
