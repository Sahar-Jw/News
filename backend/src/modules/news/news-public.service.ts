import { withoutIndexes } from '../../common/db/no-index';
import { pdfList, toStringArray } from '../../common/utils/lists';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Language, SPECIAL_CATEGORY_CODES, SpecialCategory } from '../../common/constants';
import { CONTENT_CATEGORY_CODES, RESERVED_CATEGORY_CODES } from '../../common/content-categories';
import { NEWS_MAIN_CATEGORIES, fixedNewsCategories, newsCategoryAllLabels, newsCategoryKeyOf, newsCategoryLabels } from '../../common/news-categories';
import { adminPage, paged, publicPage } from '../../common/utils/pagination';
import { codeKey, escapeLike, excerpt, normalizeLabel, shuffle } from '../../common/utils/text';
import { News } from './news.entity';
import { FileStorageService } from '../files/file-storage.service';
import { SettingsService } from '../settings/settings.service';
import { PublicNewsQueryDto } from './news.dto';
import { applyEligibility, onlyRegular } from './news.eligibility';
import { StatisticsService } from '../statistics/statistics.service';
import { ViewCounterService } from './view-counter.service';
import { ttlCache } from '../../common/utils/ttl-cache';
import { parseYoutubeId } from '../../common/utils/youtube';

const CARD_COLUMNS = ['id', 'title', 'subject', 'mainCategory', 'subcategory', 'topics', 'excerpt', 'images', 'rating', 'isFeatured', 'publishAt', 'language', 'viewCount', 'youtubeUrl', 'thumbnailLayout'];
const homeCache = ttlCache<{ settings: any; specials: News[]; featured: News[]; regular: News[] }>(Number(process.env.PUBLIC_CACHE_TTL_MS ?? 15_000));

// categories change rarely but cost two full-table scans (indexes are bypassed on purpose, see withoutIndexes): cache them, and when the
// database is slow or restarting keep serving the last good answer instead of a 500/503 (the menu must not disappear from the whole site)
const categoriesCache = ttlCache<Awaited<ReturnType<NewsPublicService['categoriesUncached']>>>(Number(process.env.CATEGORIES_CACHE_TTL_MS ?? 60_000));
const categoriesLastGood = new Map<string, unknown>();

export interface Viewer {
  authenticated: boolean;
}

@Injectable()
export class NewsPublicService {
  constructor(
    @InjectRepository(News) private readonly repo: Repository<News>,
    private readonly storage: FileStorageService,
    private readonly settings: SettingsService,
    private readonly views: ViewCounterService,
    private readonly stats: StatisticsService,
  ) {}

  /** Card = what lists/sections need. Never exposes created_by, status, or storage paths of other kinds. */
  card(n: News, withBody = false) {
    const images = toStringArray(n.images);
    // a news that has only a YouTube link and no picture shows the video's own thumbnail on its card (lists, sections, search);
    // the detail page keeps its real pictures only, because it embeds the video itself
    const ytId = parseYoutubeId(n.youtubeUrl);
    const cardImages = !withBody && !images.length && ytId ? [`https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`] : images.map((p) => this.storage.url(p));
    return {
      id: n.id,
      title: n.title,
      subject: n.subject,
      mainCategory: n.mainCategory,
      subcategory: n.subcategory,
      topics: toStringArray(n.topics),
      excerpt: n.excerpt || excerpt(n.body) || n.subject || '',
      images: cardImages,
      // card style of the first picture ('wide' | 'normal'); null = not measured yet (the browser measures it) or a video thumbnail
      coverLayout: images.length ? n.thumbnailLayout ?? null : null,
      rating: n.rating,
      isFeatured: n.isFeatured,
      publishAt: n.publishAt,
      language: n.language,
      viewCount: n.viewCount,
      hasVideo: !!n.youtubeUrl,
      ...(withBody && { body: n.body, pdf: n.pdf ? this.storage.url(n.pdf) : null, pdfs: pdfList(n).map((p) => this.storage.url(p)), youtubeId: parseYoutubeId(n.youtubeUrl) }),
    };
  }

  private base(lang: Language | undefined, v: Viewer) {
    const qb = this.repo.createQueryBuilder('n');
    applyEligibility(qb, 'n', { lang, authenticated: v.authenticated });
    return qb;
  }

  /** Lists and sections only need the card fields: never load the rich-text body (can be tens of KB per row). */
  private slim(qb: ReturnType<NewsPublicService['base']>, extra: string[] = []) {
    return qb.select([...CARD_COLUMNS, ...extra].map((c) => `n.${c}`));
  }

  private order(qb: ReturnType<NewsPublicService['base']>) {
    return qb.orderBy('n.publishAt', 'DESC').addOrderBy('n.id', 'DESC');
  }

  /** Public list ordering: newest (default), oldest, or most viewed. `id` keeps pages stable when dates tie. */
  private sorted(qb: ReturnType<NewsPublicService['base']>, sort?: 'newest' | 'oldest' | 'views') {
    if (sort === 'oldest') return qb.orderBy('n.publishAt', 'ASC').addOrderBy('n.id', 'ASC');
    if (sort === 'views') return qb.orderBy('n.viewCount', 'DESC').addOrderBy('n.publishAt', 'DESC').addOrderBy('n.id', 'DESC');
    return this.order(qb);
  }

  async list(q: PublicNewsQueryDto, v: Viewer) {
    const p = publicPage(q);
    const qb = this.slim(onlyRegular(this.base(q.lang ?? Language.AR, v), 'n'));
    // a fixed category in the link may be spelled in the other language (/media?category=… after switching language).
    // The stored value is compared trimmed, with inner spaces collapsed and in lower case, exactly like the menu lists it,
    // so every category the menu offers finds its news (a stray double space / trailing space in the stored value no longer hides it).
    if (q.category) {
      const label = normalizeLabel(q.category);
      const key = newsCategoryKeyOf(label);
      const labels = (key ? newsCategoryAllLabels(key) : [label]).map((x) => normalizeLabel(x).toLowerCase());
      qb.andWhere(`LOWER(TRIM(REGEXP_REPLACE(n.mainCategory, '\\s+', ' ', 'g'))) IN (:...cats)`, { cats: labels });
    }
    if (q.subcategory) qb.andWhere('n.subcategory = :sub', { sub: normalizeLabel(q.subcategory) });
    if (q.topics) {
      const list = [...new Set(q.topics.split(',').map(normalizeLabel).filter(Boolean))].slice(0, 10);
      if (list.length) {
        const params: Record<string, string> = {};
        const conds = list.map((t, i) => {
          params[`tp${i}`] = `%${escapeLike(JSON.stringify(t))}%`;
          return `CAST(n.topics AS TEXT) ILIKE :tp${i}`;
        });
        qb.andWhere(`(${conds.join(' OR ')})`, params);
      }
    }
    if (q.topicsAll) {
      [...new Set(q.topicsAll.split(',').map(normalizeLabel).filter(Boolean))].slice(0, 10).forEach((t, i) => qb.andWhere(`CAST(n.topics AS TEXT) ILIKE :ta${i}`, { [`ta${i}`]: `%${escapeLike(JSON.stringify(t))}%` }));
    }
    if (q.hasVideo === 'true') qb.andWhere("(n.youtubeUrl IS NOT NULL AND n.youtubeUrl <> '')");
    if (q.chairmanWord === 'true') qb.andWhere('n.mentionsChairmanWord = true');
    if (q.q) this.applyTextSearch(qb, q.q);
    if (q.dateFrom && q.dateTo && q.dateFrom > q.dateTo) throw new BadRequestException('يجب أن يكون تاريخ البداية قبل تاريخ النهاية');
    if (q.dateFrom) qb.andWhere('n.publishAt >= :dateFrom', { dateFrom: `${q.dateFrom}T00:00:00.000Z` });
    if (q.dateTo) qb.andWhere('n.publishAt < (CAST(:dateTo AS date) + 1)', { dateTo: q.dateTo });
    const [rows, total] = await this.sorted(qb, q.sort).skip(p.skip).take(p.limit).getManyAndCount();
    return paged(rows.map((r) => this.card(r)), total, p);
  }

  private applyTextSearch(qb: ReturnType<NewsPublicService['base']>, raw: string) {
    const like = `%${escapeLike(normalizeLabel(raw))}%`;
    // title + category + subcategory only – never the rich body (SRS FR-SEARCH-001/003)
    qb.andWhere('(n.title ILIKE :like OR n.mainCategory ILIKE :like OR n.subcategory ILIKE :like)', { like });
  }

  async search(q: PublicNewsQueryDto, v: Viewer) {
    const text = normalizeLabel(q.q ?? '');
    if (text.length < 2) throw new BadRequestException('اكتب حرفين على الأقل للبحث');
    return this.list({ ...q, q: text }, v);
  }

  async detail(id: number, v: Viewer, ip: string, ua: string) {
    // no language filter: a record stays reachable in its own language (SRS 26)
    const n = await this.base(undefined, v).andWhere('n.id = :id', { id }).andWhere('n.mainCategory NOT IN (:...content)', { content: CONTENT_CATEGORY_CODES }).getOne();
    if (!n) throw new NotFoundException('الصفحة غير موجودة');
    if (this.views.shouldCount(id, ip, ua)) {
      await this.repo.increment({ id }, 'viewCount', 1);
      n.viewCount += 1;
    }
    return { ...this.card(n, true), createdAt: n.createdAt, related: await this.related(n, v) };
  }

  /** Data for the link-preview page behind the share buttons. Anonymous viewer: members-only news only exposes a generic page. */
  async shareData(id: number, apiOrigin: string) {
    const n = await this.base(undefined, { authenticated: false }).andWhere('n.id = :id', { id }).andWhere('n.mainCategory NOT IN (:...content)', { content: CONTENT_CATEGORY_CODES }).getOne();
    const img = n?.images?.[0] ? this.storage.url(n.images[0]) : '';
    return {
      title: n?.title ?? 'News',
      description: n ? (excerpt(n.body) || n.subject || '').slice(0, 200) : '',
      image: img ? (/^https?:\/\//.test(img) ? img : `${apiOrigin}${img}`) : '',
      lang: n?.language ?? Language.AR,
    };
  }

  /** Same language + main category, ≥1 shared topic, ordered by shared count then newest, max 4 (SRS 13.5). */
  private async related(n: News, v: Viewer) {
    const mine = toStringArray(n.topics).map((t) => t.toLowerCase());
    if (!mine.length) return [];
    const candidates = await this.order(this.slim(this.base(n.language, v)))
      .andWhere('n.mainCategory = :mc', { mc: n.mainCategory })
      .andWhere('n.id <> :id', { id: n.id })
      .take(200)
      .getMany();
    return candidates
      .map((c) => ({ c, shared: toStringArray(c.topics).filter((t) => mine.includes(t.toLowerCase())).length }))
      .filter((x) => x.shared > 0)
      .sort((a, b) => b.shared - a.shared || (b.c.publishAt?.getTime() ?? 0) - (a.c.publishAt?.getTime() ?? 0))
      .slice(0, 4)
      .map((x) => this.card(x.c));
  }

  /**
   * Public menus, derived from published regular news only.
   * Main categories and subcategories are two independent lists (each has its own nav dropdown).
   */
  async categories(lang: Language | undefined, v: Viewer) {
    const key = `${lang ?? Language.AR}|${v.authenticated}`;
    try {
      const out = await categoriesCache(key, () => this.categoriesUncached(lang, v));
      categoriesLastGood.set(key, out);
      return out;
    } catch (e) {
      const stale = categoriesLastGood.get(key);
      if (stale) return stale as Awaited<ReturnType<NewsPublicService['categoriesUncached']>>;
      throw e;
    }
  }

  async categoriesUncached(lang: Language | undefined, v: Viewer) {
    const L = lang ?? Language.AR;
    // read from the table itself (not an index): a damaged index would list categories no news uses and hide ones that are used
    const [mainRows, subRows] = await withoutIndexes(this.repo.manager.connection, async (qr) => [
      // only categories that have news THIS visitor can see (published / scheduled-and-due, right visibility and language, ordinary news)
      await onlyRegular(this.base(L, v), 'n').select('n.mainCategory', 'v').distinct(true).setQueryRunner(qr).getRawMany(),
      await this.base(L, v).andWhere('n.subcategory IS NOT NULL').andWhere('n.mainCategory NOT IN (:...sp)', { sp: RESERVED_CATEGORY_CODES }).select('n.subcategory', 'v').distinct(true).setQueryRunner(qr).getRawMany(),
    ]);
    const sort = (rows: { v: string }[]) => rows.map((r) => r.v).sort((a, b) => a.localeCompare(b));
    // one entry per category: spelling variants (spaces, letter case, the other language, older women's labels) are merged
    const usedKeys = new Set<string>();
    const others = new Map<string, string>();
    for (const row of mainRows) {
      const label = normalizeLabel(row.v);
      if (!label) continue;
      const key = newsCategoryKeyOf(label);
      if (key) usedKeys.add(key);
      else if (!others.has(label.toLowerCase())) others.set(label.toLowerCase(), label);
    }
    // `fixed` = the media-center categories in display order; `main` = the fixed ones that have news (in that order), then any other category in use
    const main = [
      ...NEWS_MAIN_CATEGORIES.filter((c) => usedKeys.has(c.key)).map((c) => (L === Language.EN ? c.en : c.ar)),
      ...[...others.values()].sort((a, b) => a.localeCompare(b)),
    ];
    return { main, sub: sort(subRows), fixed: fixedNewsCategories(L) };
  }

  async section(code: string, lang: Language | undefined, v: Viewer) {
    const sec = codeKey(code);
    if (!SPECIAL_CATEGORY_CODES.includes(sec)) throw new NotFoundException('القسم غير موجود');
    const rows = await this.order(this.slim(this.base(lang ?? Language.AR, v), sec === SpecialCategory.COMPANY_OVERVIEW ? ['body', 'pdf', 'pdfs'] : [])).andWhere('n.mainCategory = :sec', { sec }).take(100).getMany();
    return rows.map((r) => this.card(r, sec === SpecialCategory.COMPANY_OVERVIEW));
  }

  /** One round-trip set for the whole home page; section order/visibility come from `sections_home` settings. */
  async home(lang: Language | undefined, v: Viewer) {
    const L = lang ?? Language.AR;
    // the four queries are shared by every visitor for a few seconds; shuffling below still happens on every request
    const { settings, specials, featured, regular } = await homeCache(`${L}|${v.authenticated}`, async () => {
      const [settings, specials, featured, regular] = await Promise.all([
        this.settings.publicMap(),
        this.order(this.slim(this.base(L, v))).andWhere('n.mainCategory IN (:...sp)', { sp: SPECIAL_CATEGORY_CODES }).take(500).getMany(),
        // latest 5 featured news: marked as featured by an editor, OR mentioning "رئيس الغرفة" (flag kept up to date on save).
        // Both are independent of status/visibility, but the record must still be eligible.
        this.order(this.slim(onlyRegular(this.base(L, v), 'n'))).andWhere('(n.isFeatured = true OR n.mainCategory IN (:...presidentCats))', { presidentCats: newsCategoryLabels('president') }).take(5).getMany(),
        this.order(this.slim(onlyRegular(this.base(L, v), 'n'))).take(4).getMany(),
      ]);
      return { settings, specials, featured, regular };
    });
    const by = (c: SpecialCategory) => specials.filter((s) => s.mainCategory === c);
    const card = (n: News) => this.card(n);

    return {
      lang: L,
      settings,
      breaking: by(SpecialCategory.BREAKING).slice(0, 10).map(card),
      featured: featured.map(card),
      news: regular.map(card),
      team: shuffle(by(SpecialCategory.TEAM)).slice(0, 6).map(card),
      services: by(SpecialCategory.SERVICES).slice(0, 3).map(card), // latest 3
      testimonials: shuffle(by(SpecialCategory.TESTIMONIALS)).slice(0, 4).map(card), // 4 random, new pick on every load
      partners: shuffle(by(SpecialCategory.PARTNERS).filter((p) => (p.images ?? []).length)).slice(0, 5).map((p) => ({ id: p.id, title: p.title, logo: this.storage.url(p.images![0]) })),
      experts: by(SpecialCategory.EXPERTS).slice(0, 4).map(card), // latest 4
      // the statistics managed in Settings (real numbers from the database or typed values); the older statistics news only while none are defined
      statistics: (await this.stats.forHome(L)) ?? by(SpecialCategory.STATISTICS).slice(0, 5).map(card),
      company: shuffle(by(SpecialCategory.COMPANY_OVERVIEW)).slice(0, 5).map(card), // 5 random, picture only
    };
  }
}
