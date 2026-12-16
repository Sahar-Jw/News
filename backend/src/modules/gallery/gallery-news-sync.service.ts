import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { RESERVED_CATEGORY_CODES } from '../../common/content-categories';
import { fixedNewsCategoryKey } from '../../common/news-categories';
import { toStringArray } from '../../common/utils/lists';
import { FileStorageService } from '../files/file-storage.service';
import { News } from '../news/news.entity';
import { Gallery, GalleryCategory } from './gallery.entity';

/** The gallery classification of a fixed news category (any other category = unclassified). */
const CATEGORY_OF_NEWS: Record<string, GalleryCategory> = { events: 'event', visits: 'visit', committees: 'committee', expo: 'expo', video: 'coverage' };

/**
 * Keeps one photo album per news item in step with the news (called by the news service after every save / delete):
 *  - the album takes the news title and publish date, and the news pictures (first = cover) followed by the pictures added to the album on its own;
 *  - whether visitors see it follows the news itself (status, publish time, visibility), see GalleryService.visibleOnly;
 *  - special sections (home sections, FAQ, documents ...) are not news and never get an album.
 */
@Injectable()
export class GalleryNewsSyncService {
  private readonly logger = new Logger(GalleryNewsSyncService.name);

  constructor(
    @InjectRepository(Gallery) private readonly repo: Repository<Gallery>,
    @InjectRepository(News) private readonly news: Repository<News>,
    private readonly storage: FileStorageService,
  ) {}

  /** Never throws: the news is already saved, a failed album update must not fail it (the next save repairs the album). */
  async syncSafely(newsId: number) {
    try {
      await this.syncFromNews(newsId);
    } catch (e) {
      this.logger.error(`Album sync failed for news ${newsId}: ${(e as Error).message}`);
    }
  }

  async syncFromNews(newsId: number) {
    const n = await this.news.findOne({ where: { id: newsId }, select: { id: true, title: true, mainCategory: true, images: true, thumbnailLayout: true, youtubeUrl: true, language: true, publishAt: true, createdById: true } });
    if (!n || RESERVED_CATEGORY_CODES.includes(n.mainCategory)) return;
    const own = toStringArray(n.images);
    const album = await this.repo.findOne({ where: { newsId } });
    const extras = toStringArray(album?.extraImages).filter((p) => !own.includes(p));
    const images = [...own, ...extras];
    if (!album && !own.length && !n.youtubeUrl) return; // nothing to show yet (a news with only a YouTube video does get its album: it is listed in the gallery's video tab)
    if (album && !images.length && !n.youtubeUrl) {
      await this.repo.delete({ id: album.id });
      return;
    }
    const key = fixedNewsCategoryKey(n.mainCategory);
    const fields = {
      titleAr: n.title,
      titleEn: n.language === 'en' ? n.title : '',
      images,
      extraImages: extras,
      thumbnail: own[0] ?? album?.thumbnail ?? null, // the news main picture is the album cover
      thumbnailLayout: own[0] ? n.thumbnailLayout ?? null : album?.thumbnailLayout ?? null,
      youtubeUrl: n.youtubeUrl ?? null,
      kind: n.youtubeUrl && !images.length ? ('video' as const) : ('photos' as const),
      category: (key && CATEGORY_OF_NEWS[key]) || album?.category || null,
      publishedAt: n.publishAt,
    };
    if (album) await this.repo.save(Object.assign(album, fields));
    else await this.repo.save(this.repo.create({ ...fields, newsId, committeeId: null, createdById: n.createdById }));
  }

  /** The news are being deleted: their albums go with them (the FK would remove the rows anyway) and the pictures added to the albums are deleted from storage. News pictures are left to the news service. */
  async removeForNews(newsIds: number[]) {
    if (!newsIds.length) return;
    const albums = await this.repo.find({ where: { newsId: In(newsIds) } });
    if (!albums.length) return;
    await this.repo.delete({ id: In(albums.map((a) => a.id)) });
    await this.storage.removeMany(albums.flatMap((a) => toStringArray(a.extraImages)));
  }

  /** true when a stored path is still used by an album (so the news service must not delete the file) */
  async isReferenced(path: string): Promise<boolean> {
    const escaped = JSON.stringify(path).replace(/[\\%_]/g, (c) => `\\${c}`);
    return (await this.repo.createQueryBuilder('g').where('CAST(g.images AS TEXT) ILIKE :p', { p: `%${escaped}%` }).getCount()) > 0;
  }
}
