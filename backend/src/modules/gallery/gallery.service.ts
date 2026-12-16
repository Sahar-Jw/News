import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { uploadLimits } from '../../common/upload-limits';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository, SelectQueryBuilder } from 'typeorm';
import { NewsStatus, Visibility } from '../../common/constants';
import { toStringArray } from '../../common/utils/lists';
import { asCoverLayout, nextCoverLayout } from '../../common/utils/cover';
import { News } from '../news/news.entity';
import { } from '../../common/constants';
import { AuthUser } from '../../common/types';
import { adminPage, paged, publicPage } from '../../common/utils/pagination';
import { applyColumnFilters } from '../../common/utils/column-filters';
import { escapeLike } from '../../common/utils/text';
import { AuditService } from '../audit/audit.service';
import { FileStorageService } from '../files/file-storage.service';
import { parseYoutubeId, youtubeWatchUrl } from '../../common/utils/youtube';
import { GALLERY_CATEGORIES, Gallery, GalleryCategory, GalleryKind, galleryCoverPath } from './gallery.entity';
import { CreateGalleryDto, GalleryAdminQueryDto, PublicGalleryQueryDto, UpdateGalleryDto } from './gallery.dto';
import { removedChanges } from '../audit/audit-snapshot';

@Injectable()
export class GalleryService {
  constructor(
    @InjectRepository(Gallery) private readonly repo: Repository<Gallery>,
    @InjectRepository(News) private readonly news: Repository<News>,
    private readonly storage: FileStorageService,
    private readonly audit: AuditService,
  ) {}

  present(g: Gallery) {
    const images = g.images ?? [];
    const extra = toStringArray(g.extraImages);
    return {
      id: g.id, titleAr: g.titleAr, titleEn: g.titleEn ?? '', kind: g.kind, youtubeUrl: g.youtubeUrl ?? '', category: g.category ?? '', images, imageUrls: images.map((p) => this.storage.url(p)), imageCount: images.length, thumbnail: galleryCoverPath(g), thumbnailLayout: g.thumbnailLayout ?? null, committeeId: g.committeeId ? Number(g.committeeId) : null,
      // news albums: title, date, cover and the news pictures follow the news; only `extraImages` are edited on the album itself
      newsId: g.newsId ? Number(g.newsId) : null, extraImages: extra, extraImageUrls: extra.map((p) => this.storage.url(p)), publishedAt: g.publishedAt, createdAt: g.createdAt, updatedAt: g.updatedAt,
    };
  }

  async list(q: GalleryAdminQueryDto) {
    const p = adminPage(q);
    const qb = this.repo.createQueryBuilder('g');
    if (q.q) {
      const like = `%${escapeLike(q.q)}%`;
      qb.andWhere(new Brackets((b) => b.where('g.titleAr ILIKE :like', { like }).orWhere('g.titleEn ILIKE :like', { like })));
    }
    if (q.type === 'video') qb.andWhere('g.youtubeUrl IS NOT NULL');
    if (q.type === 'photos') qb.andWhere("jsonb_array_length(coalesce(g.images, '[]'::jsonb)) > 0");
    if (q.category) qb.andWhere('g.category = :cat', { cat: q.category });
    if (q.committeeId) qb.andWhere('g.committeeId = :committeeId', { committeeId: q.committeeId });
    if (q.from) qb.andWhere('g.createdAt >= :from', { from: new Date(`${q.from.slice(0, 10)}T00:00:00`) });
    if (q.to) qb.andWhere('g.createdAt <= :to', { to: new Date(`${q.to.slice(0, 10)}T23:59:59.999`) });
    applyColumnFilters(qb, q.cf, { titleAr: 'g.titleAr', titleEn: 'g.titleEn' });
    qb.orderBy('g.id', q.sortDir?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC');
    const [rows, total] = await qb.skip(p.skip).take(p.limit).getManyAndCount();
    return paged(rows.map((r) => this.present(r)), total, p);
  }

  /** one album / video for the edit window */
  async adminOne(id: number) {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('المعرض غير موجود');
    return this.present(g);
  }

  /** The video is optional: empty = none; a given link must be a valid YouTube link (stored in its canonical form). */
  private youtubeOf(given: string | null | undefined): string | null {
    if (!given || !given.trim()) return null;
    const id = parseYoutubeId(given);
    if (!id) throw new BadRequestException('رابط يوتيوب غير صالح');
    return youtubeWatchUrl(id);
  }

  /** 'video' only when the item has a video and no pictures; anything else is 'photos' (the column is kept for older readers). */
  private kindOf(youtubeUrl: string | null, imageCount: number): GalleryKind {
    return youtubeUrl && imageCount === 0 ? 'video' : 'photos';
  }

  /** The cover as sent by the form: a kept picture's path, or "new:<n>" = the n-th file of this request. Anything else = no choice (the first picture). */
  private thumbOf(given: string | null | undefined, kept: string[], added: string[]): string | null {
    if (!given) return null;
    const m = /^new:(\d+)$/.exec(given);
    if (m) return added[Number(m[1])] ?? null;
    return kept.includes(given) ? given : null;
  }

  async create(dto: CreateGalleryDto, files: Express.Multer.File[], actor: AuthUser) {
    const youtubeUrl = this.youtubeOf(dto.youtubeUrl);
    // both parts are optional, but an item needs at least one of them
    if (!files?.length && !youtubeUrl) throw new BadRequestException('أضف صورة أو فيديو واحداً على الأقل');
    if ((files?.length ?? 0) > uploadLimits.imagesPerRecord) throw new BadRequestException('عدد الصور كبير جداً');
    const paths = await this.storage.saveImages(files ?? [], 'gallery');
    try {
      const saved = await this.repo.save(this.repo.create({
        titleAr: dto.titleAr.trim(), titleEn: (dto.titleEn ?? '').trim(), kind: this.kindOf(youtubeUrl, paths.length), youtubeUrl, category: (dto.category ?? null) as GalleryCategory | null,
        images: paths, thumbnail: this.thumbOf(dto.thumbnail, [], paths), thumbnailLayout: asCoverLayout(dto.thumbnailLayout), committeeId: dto.committeeId ?? null, createdById: actor.id,
      }));
      await this.audit.log({ category: 'gallery', action: 'create', description: `${paths.length ? 'إضافة معرض صور' : 'إضافة فيديو'}: ${saved.titleAr}`, actorId: actor.id, entityType: 'galleries', entityId: saved.id });
      return this.present(saved);
    } catch (e) {
      await this.storage.removeMany(paths);
      throw e;
    }
  }

  async update(id: number, dto: UpdateGalleryDto, files: Express.Multer.File[], actor: AuthUser) {
    const g = await this.repo.findOne({ where: { id } });
    if (!g) throw new NotFoundException('المعرض غير موجود');
    // an album of a news item: the news owns the title, the video, the date and its own pictures; here only the extra pictures change
    const linked = !!g.newsId;
    const newsImages = linked ? toStringArray((await this.news.findOne({ where: { id: g.newsId! }, select: { id: true, images: true } }))?.images) : [];
    const existing = linked ? toStringArray(g.extraImages) : g.images ?? [];
    const keep = dto.keepImages ?? existing;
    if (keep.some((p) => !existing.includes(p))) throw new BadRequestException('مسار صورة غير موجود في السجل');
    const youtubeUrl = linked ? g.youtubeUrl : this.youtubeOf(dto.youtubeUrl !== undefined ? dto.youtubeUrl : g.youtubeUrl);
    if (!linked && keep.length + (files?.length ?? 0) < 1 && !youtubeUrl) throw new BadRequestException('يجب أن يحتوي العنصر على صورة أو فيديو واحد على الأقل');
    if (newsImages.length + keep.length + (files?.length ?? 0) > uploadLimits.imagesPerRecord) throw new BadRequestException('عدد الصور كبير جداً');
    const removed = existing.filter((p) => !keep.includes(p));
    const added = await this.storage.saveImages(files ?? [], 'gallery');
    try {
      if (!linked) {
        g.titleAr = dto.titleAr?.trim() ?? g.titleAr;
        g.titleEn = dto.titleEn !== undefined ? dto.titleEn.trim() : g.titleEn ?? '';
        g.youtubeUrl = youtubeUrl;
      }
      if (dto.committeeId !== undefined) g.committeeId = dto.committeeId;
      if (dto.category !== undefined) g.category = (dto.category ?? null) as GalleryCategory | null;
      if (linked) {
        g.extraImages = [...keep, ...added];
        g.images = [...newsImages, ...g.extraImages]; // the news pictures first, the cover stays the news main picture
      } else {
        g.images = [...keep, ...added];
        g.kind = this.kindOf(youtubeUrl, g.images.length);
        // cover: what the form sent; when it sent nothing the old one stays while its picture is still there
        const oldCover = galleryCoverPath(g) ?? undefined;
        g.thumbnail = dto.thumbnail !== undefined ? this.thumbOf(dto.thumbnail, keep, added) : g.thumbnail && keep.includes(g.thumbnail) ? g.thumbnail : null;
        // the card style belongs to the cover picture: kept while the cover is the same, else what the form measured (or empty)
        g.thumbnailLayout = nextCoverLayout(dto.thumbnailLayout, g.thumbnailLayout, oldCover, galleryCoverPath(g) ?? undefined);
      }
      const saved = await this.repo.save(g);
      await this.storage.removeMany(removed);
      await this.audit.log({ category: 'gallery', action: 'update', description: `تعديل معرض صور: ${saved.titleAr}`, actorId: actor.id, entityType: 'galleries', entityId: id });
      return this.present(saved);
    } catch (e) {
      await this.storage.removeMany(added);
      throw e;
    }
  }

  async bulkRemove(ids: number[], actor: AuthUser) {
    const unique = [...new Set(ids)];
    const rows = await this.repo.find({ where: { id: In(unique) } });
    if (rows.length !== unique.length) throw new NotFoundException('بعض المعارض غير موجودة');
    await this.repo.delete({ id: In(unique) });
    // the pictures of a news album that come from the news belong to the news: only the ones added to the album itself are deleted
    await this.storage.removeMany(rows.flatMap((r) => (r.newsId ? toStringArray(r.extraImages) : r.images ?? [])));
    await this.audit.log({ category: 'gallery', action: 'delete', description: `حذف ${rows.length} معرض صور`, actorId: actor.id, entityType: 'galleries', details: { ids: unique }, changes: removedChanges('galleries', rows) });
    return { deleted: rows.length };
  }

  // ---------------------------------------------------------------- public
  /** Cover picture: the chosen thumbnail, else the first uploaded picture, else (for a video) YouTube's own thumbnail. */
  private cover(g: Gallery, id: string | null) {
    const rel = galleryCoverPath(g);
    return rel ? this.storage.url(rel) : id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  }

  /** Albums of a news item are public only while the news itself is (published or its time has come, and public). Other albums are always public. */
  private visibleOnly(qb: SelectQueryBuilder<Gallery>) {
    qb.leftJoin(News, 'gn', 'gn.id = g.newsId').andWhere(
      new Brackets((b) =>
        b.where('g.newsId IS NULL').orWhere(
          `(gn.visibility = :gvPub AND ((gn.status = :gsPub AND (gn.publishAt IS NULL OR gn.publishAt <= :gNow)) OR (gn.status = :gsSch AND gn.publishAt <= :gNow)))`,
          { gvPub: Visibility.PUBLIC, gsPub: NewsStatus.PUBLISHED, gsSch: NewsStatus.SCHEDULED, gNow: new Date() },
        ),
      ),
    );
    return qb;
  }

  private card(g: Gallery, lang: string) {
    const youtubeId = parseYoutubeId(g.youtubeUrl);
    const images = (g.images ?? []).map((p) => this.storage.url(p));
    return {
      id: g.id, title: (lang === 'en' && g.titleEn) || g.titleAr, kind: g.kind, category: g.category, newsId: g.newsId ? Number(g.newsId) : null, youtubeId, hasVideo: !!youtubeId, hasImages: images.length > 0,
      thumb: this.cover(g, youtubeId), thumbLayout: galleryCoverPath(g) ? g.thumbnailLayout ?? null : null, images, createdAt: g.createdAt, date: g.publishedAt ?? g.createdAt,
    };
  }

  /** "photos" = has at least one picture; "video" = has a video. An item with both is found under each. */
  private applyType(qb: SelectQueryBuilder<Gallery>, type?: string) {
    if (type === 'photos') qb.andWhere(`jsonb_array_length(COALESCE(g.images, CAST('[]' AS jsonb))) > 0`);
    else if (type === 'video') qb.andWhere('g.youtubeUrl IS NOT NULL');
  }

  async publicList(q: PublicGalleryQueryDto) {
    const p = publicPage(q);
    const qb = this.visibleOnly(this.repo.createQueryBuilder('g')).addSelect('COALESCE(g.publishedAt, g.createdAt)', 'g_shown_at').orderBy('g_shown_at', 'DESC').addOrderBy('g.id', 'DESC').skip(p.skip).take(p.limit);
    if (q.committeeId) qb.andWhere('g.committeeId = :cid', { cid: q.committeeId });
    this.applyType(qb, q.type);
    if (q.category) qb.andWhere('g.category = :cat', { cat: q.category });
    if (q.year) qb.andWhere('EXTRACT(YEAR FROM COALESCE(g.publishedAt, g.createdAt)) = :year', { year: q.year });
    const [rows, total] = await qb.getManyAndCount();
    return paged(rows.map((r) => this.card(r, q.lang ?? 'ar')), total, p);
  }

  /** Categories that have at least one item, with their counts (the filter chips of the public page). */
  async publicCategories(type?: string) {
    const qb = this.visibleOnly(this.repo.createQueryBuilder('g')).select('g.category', 'category').addSelect('COUNT(*)', 'n').andWhere('g.category IS NOT NULL').groupBy('g.category');
    this.applyType(qb, type);
    const rows = await qb.getRawMany();
    return GALLERY_CATEGORIES.filter((c) => rows.some((r) => r.category === c)).map((c) => ({ category: c, count: Number(rows.find((r) => r.category === c)!.n) }));
  }

  /** Years that have at least one item (the archive filter of the media center), newest first. */
  async publicYears(type?: string) {
    const qb = this.visibleOnly(this.repo.createQueryBuilder('g')).select('EXTRACT(YEAR FROM COALESCE(g.publishedAt, g.createdAt))', 'y').groupBy('y').orderBy('y', 'DESC');
    this.applyType(qb, type);
    const rows = await qb.getRawMany();
    return rows.map((r) => Number(r.y)).filter((y) => Number.isFinite(y));
  }

  async publicOne(id: number, lang = 'ar') {
    const g = await this.visibleOnly(this.repo.createQueryBuilder('g')).andWhere('g.id = :id', { id }).getOne();
    if (!g) throw new NotFoundException('المعرض غير موجود');
    return this.card(g, lang);
  }
}
