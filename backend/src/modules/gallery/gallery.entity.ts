import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { TimestampedEntity } from '../../common/entities/base.entity';
import { News } from '../news/news.entity';
import { User } from '../users/user.entity';

export const GALLERY_KINDS = ['photos', 'video'] as const;
export type GalleryKind = (typeof GALLERY_KINDS)[number];
/** Visual archive classification (document 6.20); empty = unclassified */
export const PHOTO_CATEGORIES = ['meeting', 'event', 'exhibition', 'conference', 'visit', 'committee', 'course', 'expo'] as const;
/** Video archive classification: activities, media coverage, meetings / encounters */
export const VIDEO_CATEGORIES = ['activity', 'coverage', 'encounter'] as const;
export const GALLERY_CATEGORIES = [...PHOTO_CATEGORIES, ...VIDEO_CATEGORIES] as const;
export type GalleryCategory = (typeof GALLERY_CATEGORIES)[number];

@Entity('galleries')
@Index('uq_galleries_news_id', ['newsId'], { unique: true, where: '"news_id" IS NOT NULL' })
export class Gallery extends TimestampedEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: number;

  @Column({ name: 'title_ar', length: 255 })
  titleAr: string;

  /** optional: an empty string when no English title was given (readers then fall back to the Arabic one) */
  @Column({ name: 'title_en', length: 255, default: '' })
  titleEn: string;

  /**
   * Derived, kept for older readers: 'video' when the item has a YouTube video and no pictures, else 'photos'.
   * An item can hold pictures AND a video; use `images` / `youtubeUrl` to know what it contains.
   */
  @Column({ type: 'varchar', length: 10, default: 'photos' })
  kind: GalleryKind;

  /** canonical https://www.youtube.com/watch?v=... (only when kind = video) */
  @Column({ name: 'youtube_url', type: 'varchar', length: 255, nullable: true })
  youtubeUrl: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  category: GalleryCategory | null;

  /** relative storage paths (optional, but an item needs at least one picture or a video) */
  @Column({ type: 'jsonb', nullable: true })
  images: string[] | null;

  /** the picture chosen as the cover (one of `images`); empty = the first picture, else YouTube's own thumbnail */
  @Column({ type: 'varchar', length: 255, nullable: true })
  thumbnail: string | null;

  /** Card style of the cover picture: 'wide' (landscape, shown whole across the card) or 'normal' (the usual card). Empty = not measured yet. */
  @Column({ name: 'thumbnail_layout', type: 'varchar', length: 10, nullable: true })
  thumbnailLayout: 'wide' | 'normal' | null;

  /** optional: the album belongs to a committee and appears in its "photos" tab (FK committees.id, ON DELETE SET NULL) */
  @Column({ name: 'committee_id', type: 'bigint', nullable: true })
  committeeId: number | null;

  /** set when the album belongs to a news item (created / kept in step automatically when the news is saved); one album per news */
  @Column({ name: 'news_id', type: 'bigint', nullable: true })
  newsId: number | null;

  @ManyToOne(() => News, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'news_id', foreignKeyConstraintName: 'fk_galleries_news' })
  news: News | null;

  /** pictures added to a news album on its own (not coming from the news). `images` of such an album = the news pictures + these. */
  @Column({ name: 'extra_images', type: 'jsonb', nullable: true })
  extraImages: string[] | null;

  /** the date shown for the album: the news publish date for a news album; empty = created_at */
  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ name: 'created_by', type: 'bigint', nullable: true })
  createdById: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User | null;
}

/** Relative path of the cover picture of an item: the chosen thumbnail (if it is still one of its pictures), else the first picture. */
export function galleryCoverPath(g: Pick<Gallery, 'images' | 'thumbnail'>): string | null {
  const images = g.images ?? [];
  return g.thumbnail && images.includes(g.thumbnail) ? g.thumbnail : images[0] ?? null;
}
