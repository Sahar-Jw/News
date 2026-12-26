import { randomUUID } from 'crypto';
import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { AuthUser } from '../../common/types';
import { applyColumnFilters } from '../../common/utils/column-filters';
import { adminPage, paged } from '../../common/utils/pagination';
import { escapeLike } from '../../common/utils/text';
import { UPLOAD_LIMITS_CATEGORY, UPLOAD_LIMIT_DEFS, UploadLimitKey, applyUploadLimits } from '../../common/upload-limits';
import { SiteSetting } from './site-setting.entity';
import { AuditService } from '../audit/audit.service';
import { WOMEN_HERO_KEY, WomenHero, readWomenHero } from './women-hero';
import { WOMEN_MEMBERSHIP_KEY, WOMEN_SERVICE_FOLDER, readWomenMembership, womenServiceFiles } from './women-services';
import type { CreateServiceDto, UpdateServiceDto } from '../services/services.dto';
import type { ServiceFiles } from '../services/services.controller';
import { FileStorageService, HERO_WIDTH } from '../files/file-storage.service';
import { NavItem } from '../nav/nav.entity';
import { SettingsListQueryDto } from './settings.dto';

/**
 * The settings whose picture is a hero / banner (fills the page width): the home hero slides, the EXPO hero and the EXPO banner / slider.
 * They keep their width (up to 1920 px). Every other picture is fitted inside 800 x 800 px.
 */
const isHeroSetting = (category: string, key: string) =>
  (category === 'hero' && /^slide\d+_image$/.test(key)) || (category === 'expo' && key === 'hero_image') || (category === 'promo' && key === 'image');


/** Quick links under the home hero: how many there are (the home page shows up to 6). */
export const SHORTCUT_SLOTS = 6;
/** Pages that are not in the main menu but make sense as a quick link. */
/** Slides of the home hero (each can have a button). */
const HERO_SLIDES = 5;
const EXTRA_PAGES: PageOption[] = [
  { url: '/', titleAr: 'الصفحة الرئيسية', titleEn: 'Home page', group: null },
  { url: '/agenda', titleAr: 'أجندة الغرفة', titleEn: 'Chamber agenda', group: null },
  { url: '/occasions', titleAr: 'المعارض والفعاليات', titleEn: 'Exhibitions & events', group: null },
  { url: '/contact', titleAr: 'اتصل بنا', titleEn: 'Contact us', group: null },
  { url: '/subscribe', titleAr: 'الاشتراك في النشرة البريدية', titleEn: 'Newsletter subscription', group: null },
  // pages that may not be in the main menu (or were renamed there): always available in every page picker
  { url: '/media', titleAr: 'المركز الإعلامي', titleEn: 'Media center', group: null },
  { url: '/media?tab=press', titleAr: 'المركز الإعلامي — بيانات ومناسبات', titleEn: 'Media center — Statements & occasions', group: null },
  { url: '/media?tab=video', titleAr: 'المركز الإعلامي — أخبار مصورة', titleEn: 'Media center — Video news', group: null },
  { url: '/documents', titleAr: 'القرارات والتعاميم', titleEn: 'Decisions & circulars', group: null },
  { url: '/library', titleAr: 'المكتبة والأرشيف الرقمي', titleEn: 'Library & digital archive', group: null },
  { url: '/chairman-word', titleAr: 'كلمة رئيس الغرفة', titleEn: 'Chairman’s word', group: null },
  { url: '/gallery', titleAr: 'معرض الصور', titleEn: 'Image gallery', group: null },
  { url: '/committees', titleAr: 'اللجان', titleEn: 'Committees', group: null },
  { url: '/committees/women', titleAr: 'لجنة سيدات الأعمال', titleEn: 'Women Business Committee', group: null },
  { url: '/board', titleAr: 'مجلس الإدارة', titleEn: 'Board', group: null },
  { url: '/training', titleAr: 'مركز التدريب', titleEn: 'Training center', group: null },
  { url: '/incubator', titleAr: 'حاضنة الأعمال', titleEn: 'Business incubator', group: null },
  { url: '/one-stop', titleAr: 'مركز خدمة التجار', titleEn: 'Merchant Service Center', group: null },
  { url: '/membership', titleAr: 'الانتساب', titleEn: 'Membership', group: null },
  { url: '/medical', titleAr: 'المركز الطبي', titleEn: 'Medical center', group: null },
  { url: '/faq', titleAr: 'الأسئلة الشائعة', titleEn: 'FAQ', group: null },
  { url: '/get2trade', titleAr: 'غيت تو تريد', titleEn: 'Get2Trade', group: null },
  { url: '/expo', titleAr: 'DCC EXPO', titleEn: 'DCC EXPO', group: null },
];

export interface PageOption { url: string; titleAr: string; titleEn: string; group: { ar: string; en: string } | null }

@Injectable()
export class SettingsService implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  constructor(
    @InjectRepository(SiteSetting) private readonly repo: Repository<SiteSetting>,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
    @InjectRepository(NavItem) private readonly navItems: Repository<NavItem>,
  ) {}

  /** The upload limits (Settings -> Upload limits) are read at start-up and every minute, so every server copy follows a change within a minute. */
  async onModuleInit() {
    await this.loadUploadLimits();
    this.timer = setInterval(() => void this.loadUploadLimits(), 60_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async loadUploadLimits() {
    try {
      const rows = await this.repo.find({ where: { category: UPLOAD_LIMITS_CATEGORY } });
      applyUploadLimits(Object.fromEntries(rows.map((r) => [r.key, r.value])));
    } catch (e) {
      new Logger('SettingsService').warn(`upload limits not loaded: ${(e as Error).message}`); // keeps the limits it already has
    }
  }

  /** Typed value for API consumers. */
  typed(s: SiteSetting): any {
    const v = s.value;
    if (v === null || v === '') return s.valueType === 'boolean' ? false : null;
    switch (s.valueType) {
      case 'number':
        return Number(v);
      case 'boolean':
        return v === 'true' || v === '1';
      case 'json':
        try {
          return JSON.parse(v);
        } catch {
          return null;
        }
      case 'file':
        return v; // relative path; use fileUrl for the link
      default:
        return v;
    }
  }

  present(s: SiteSetting) {
    return {
      id: s.id,
      category: s.category,
      key: s.key,
      valueType: s.valueType,
      value: this.typed(s),
      fileUrl: s.valueType === 'file' ? this.storage.url(s.value) : undefined,
      updatedAt: s.updatedAt,
    };
  }

  /** Validates and converts an incoming value to its stored string form (SRS FR-SET-002). */
  private encode(s: SiteSetting, value: any): string | null {
    if (value === null || value === undefined || value === '') return null; // empty = unset (hidden on site)
    const bad = (m: string) => new BadRequestException(`القيمة غير صالحة للنوع ${s.valueType}: ${m}`);
    switch (s.valueType) {
      case 'text':
        if (typeof value !== 'string') throw bad('يجب أن تكون نصاً');
        if (value.length > 20000) throw bad('النص طويل جداً');
        return value;
      case 'number': {
        const n = typeof value === 'number' ? value : Number(value);
        if (typeof value === 'boolean' || !Number.isFinite(n)) throw bad('يجب أن تكون رقماً');
        return String(n);
      }
      case 'boolean':
        if (value === true || value === 'true') return 'true';
        if (value === false || value === 'false') return 'false';
        throw bad('يجب أن تكون true أو false');
      case 'url':
        try {
          const u = new URL(String(value));
          if (!['http:', 'https:'].includes(u.protocol)) throw new Error();
          return u.toString();
        } catch {
          throw bad('رابط http/https غير صالح');
        }
      case 'color':
        if (typeof value !== 'string' || !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value)) throw bad('لون HEX مثل #0b5ed7');
        return value;
      case 'file':
        // files are set through the upload endpoint; here only a relative path (or clearing) is accepted
        if (typeof value !== 'string' || !this.storage.resolveSafe(value) || value.startsWith('private/')) throw bad('مسار ملف نسبي غير صالح');
        return value;
      case 'json':
        try {
          const str = typeof value === 'string' ? value : JSON.stringify(value);
          JSON.parse(str);
          if (str.length > 200000) throw new Error();
          return str;
        } catch {
          throw bad('JSON غير صالح');
        }
    }
  }

  private async getOrFail(id: number) {
    const s = await this.repo.findOne({ where: { id } });
    if (!s) throw new NotFoundException('الإعداد غير موجود');
    return s;
  }

  async list(q: SettingsListQueryDto) {
    const p = adminPage(q);
    const qb = this.repo.createQueryBuilder('s');
    if (q.category) qb.andWhere('s.category = :c', { c: q.category });
    if (q.q) {
      const like = `%${escapeLike(q.q)}%`;
      qb.andWhere(new Brackets((b) => b.where('s.key ILIKE :like', { like }).orWhere('s.value ILIKE :like', { like })));
    }
    applyColumnFilters(qb, q.cf, { category: 's.category', key: 's.key', valueType: 's.valueType', value: 's.value' });
    qb.orderBy('s.category', 'ASC').addOrderBy('s.id', 'ASC');
    const [rows, total] = await qb.skip(p.skip).take(p.limit).getManyAndCount();
    return paged(rows.map((r) => this.present(r)), total, p);
  }

  async categories() {
    const rows = await this.repo.createQueryBuilder('s').select('s.category', 'category').addSelect('COUNT(*)', 'count').groupBy('s.category').orderBy('s.category').getRawMany();
    return rows.map((r) => ({ category: r.category, count: Number(r.count) }));
  }

  async update(id: number, value: any, actor: AuthUser) {
    const s = await this.getOrFail(id);
    const old = s.value;
    s.value = this.encode(s, value);
    if (s.category === UPLOAD_LIMITS_CATEGORY) {
      const d = UPLOAD_LIMIT_DEFS[s.key as UploadLimitKey];
      const n = Number(s.value);
      if (!d || s.value === null || !Number.isInteger(n) || n < d.min || n > d.max) throw new BadRequestException(`القيمة يجب أن تكون عدداً صحيحاً بين ${d?.min ?? 1} و ${d?.max ?? 100}`);
    }
    await this.repo.save(s);
    if (s.category === UPLOAD_LIMITS_CATEGORY) await this.loadUploadLimits();
    if (s.valueType === 'file' && old && old !== s.value) await this.removeFileUnlessShared(old, id);
    if (s.category === 'women' && s.key === WOMEN_MEMBERSHIP_KEY) {
      const kept = new Set(womenServiceFiles(s.value)); // a deleted service takes its picture and form with it
      await this.storage.removeMany(womenServiceFiles(old).filter((p) => !kept.has(p)));
    }
    await this.audit.log({ category: 'settings', action: 'update', description: `تعديل الإعداد ${s.category}.${s.key}`, actorId: actor.id, entityType: 'site_settings', entityId: id, details: { key: `${s.category}.${s.key}` } });
    return this.present(s);
  }

  /** Two settings can point at the same picture (e.g. the home EXPO slide image was filled from the EXPO hero image): a file is deleted only when no other setting still uses it. */
  private async removeFileUnlessShared(path: string | null, exceptId: number) {
    if (!path) return;
    const others = await this.repo.createQueryBuilder('s').where('s.valueType = :t AND s.value = :v AND s.id <> :id', { t: 'file', v: path, id: exceptId }).getCount();
    if (!others) await this.storage.remove(path);
  }

  // ---------------------------------------------------------------- women page hero slides
  private async womenHeroRow() {
    const found = await this.repo.findOne({ where: { category: 'women', key: WOMEN_HERO_KEY } });
    return found ?? this.repo.create({ category: 'women', key: WOMEN_HERO_KEY, valueType: 'json', value: null });
  }

  private presentWomenHero(data: WomenHero) {
    return { seconds: data.seconds, slides: data.slides.map((x) => ({ ...x, url: this.storage.url(x.image) })) };
  }

  private async writeWomenHero(row: SiteSetting, data: WomenHero, actor: AuthUser) {
    row.value = JSON.stringify(data);
    await this.repo.save(row);
    await this.audit.log({ category: 'settings', action: 'update', description: 'تعديل شرائح واجهة صفحة سيدات الأعمال', actorId: actor.id, entityType: 'site_settings', entityId: row.id });
    return this.presentWomenHero(data);
  }

  async womenHero() {
    return this.presentWomenHero(readWomenHero((await this.womenHeroRow()).value));
  }

  /** Adds a slide (no id: the picture is required) or edits one (a new picture replaces the old one). */
  async saveWomenSlide(id: string | null, dto: { titleAr: string; titleEn?: string }, file: Express.Multer.File | undefined, actor: AuthUser) {
    const row = await this.womenHeroRow();
    const data = readWomenHero(row.value);
    const current = id ? data.slides.find((x) => x.id === id) : undefined;
    if (id && !current) throw new NotFoundException('الشريحة غير موجودة');
    if (!dto.titleAr?.trim()) throw new BadRequestException('العنوان بالعربية مطلوب');
    if (!current && !file) throw new BadRequestException('صورة الشريحة مطلوبة');
    const image = file ? await this.storage.saveImage(file, 'site', HERO_WIDTH, null) : current!.image;
    const next = { id: current?.id ?? randomUUID(), titleAr: dto.titleAr.trim(), titleEn: dto.titleEn?.trim() ?? '', image };
    data.slides = current ? data.slides.map((x) => (x.id === next.id ? next : x)) : [...data.slides, next];
    let result: ReturnType<SettingsService['presentWomenHero']>;
    try {
      result = await this.writeWomenHero(row, data, actor);
    } catch (e) {
      if (file) await this.storage.remove(image);
      throw e;
    }
    if (file && current) await this.storage.remove(current.image);
    return result;
  }

  async removeWomenSlide(id: string, actor: AuthUser) {
    const row = await this.womenHeroRow();
    const data = readWomenHero(row.value);
    const gone = data.slides.find((x) => x.id === id);
    if (!gone) throw new NotFoundException('الشريحة غير موجودة');
    data.slides = data.slides.filter((x) => x.id !== id);
    const result = await this.writeWomenHero(row, data, actor);
    await this.storage.remove(gone.image);
    return result;
  }

  async orderWomenSlides(ids: string[], actor: AuthUser) {
    const row = await this.womenHeroRow();
    const data = readWomenHero(row.value);
    const at = (x: { id: string }) => { const i = ids.indexOf(x.id); return i < 0 ? ids.length : i; };
    data.slides = [...data.slides].sort((a, b) => at(a) - at(b));
    return this.writeWomenHero(row, data, actor);
  }

  async womenHeroSeconds(seconds: number, actor: AuthUser) {
    const row = await this.womenHeroRow();
    return this.writeWomenHero(row, { ...readWomenHero(row.value), seconds }, actor);
  }

  // ---------------------------------------------------------------- women membership services
  /** Adds (no id) or edits one service; only the fields that were sent change. Returns the whole membership value. */
  async saveWomenService(id: string | null, dto: CreateServiceDto | UpdateServiceDto, files: ServiceFiles | undefined, actor: AuthUser) {
    const row = (await this.repo.findOne({ where: { category: 'women', key: WOMEN_MEMBERSHIP_KEY } }))
      ?? this.repo.create({ category: 'women', key: WOMEN_MEMBERSHIP_KEY, valueType: 'json', value: null });
    const data = readWomenMembership(row.value);
    const current = id ? data.services.find((x) => x.id === id) : undefined;
    if (id && !current) throw new NotFoundException('الخدمة غير موجودة');

    const { removeImage, removeForm, feeTiersAr, feeTiersEn, ...fields } = dto as UpdateServiceDto;
    const next: Record<string, string> = { ...current, id: current?.id ?? randomUUID() };
    for (const [k, v] of Object.entries({ ...fields, feesAr: feeTiersAr, feesEn: feeTiersEn })) {
      if (v !== undefined) next[k] = v === null ? '' : String(v).trim();
    }
    next.kind = 'membership';
    if (removeImage) delete next.imagePath;
    if (removeForm) delete next.formPath;

    const written: string[] = [];
    try {
      const image = files?.image?.[0];
      const form = files?.form?.[0];
      if (image) written.push((next.imagePath = await this.storage.saveImage(image, WOMEN_SERVICE_FOLDER)));
      if (form) written.push((next.formPath = await this.storage.saveDocument(form, WOMEN_SERVICE_FOLDER)));
      const old = womenServiceFiles(row.value);
      data.services = current ? data.services.map((x) => (x.id === id ? next : x)) : [...data.services, next];
      const value = JSON.stringify(data);
      if (value.length > 200000) throw new BadRequestException('بيانات صفحة الانتساب كبيرة جداً');
      row.value = value;
      await this.repo.save(row);
      const kept = new Set(womenServiceFiles(value));
      await this.storage.removeMany(old.filter((p) => !kept.has(p)));
    } catch (e) {
      await this.storage.removeMany(written); // nothing saved: do not leave orphan files
      throw e;
    }
    await this.audit.log({ category: 'settings', action: 'update', description: `${current ? 'تعديل' : 'إضافة'} خدمة لسيدات الأعمال: ${next.nameAr}`, actorId: actor.id, entityType: 'site_settings', entityId: row.id });
    return data;
  }

  async uploadFile(id: number, file: Express.Multer.File, actor: AuthUser) {
    const s = await this.getOrFail(id);
    if (s.valueType !== 'file') throw new BadRequestException('هذا الإعداد ليس من نوع ملف');
    if (!file) throw new BadRequestException('لم يتم إرسال ملف');
    const rel = s.key === 'favicon'
      ? await this.storage.saveFavicon(file, 'site')
      : (s.category === 'media' && s.key === 'kit_identity_file'
        ? await this.storage.savePdf(file, 'site')
        : (isHeroSetting(s.category, s.key) ? await this.storage.saveImage(file, 'site', HERO_WIDTH, null) : await this.storage.saveImage(file, 'site')));
    const old = s.value;
    try {
      s.value = rel;
      await this.repo.save(s);
    } catch (e) {
      await this.storage.remove(rel);
      throw e;
    }
    await this.removeFileUnlessShared(old, id);
    await this.audit.log({ category: 'settings', action: 'update.file', description: `تحديث ملف الإعداد ${s.category}.${s.key}`, actorId: actor.id, entityType: 'site_settings', entityId: id });
    return this.present(s);
  }

  // ---------------------------------------------------------------- home quick links: the admin picks pages, the titles come with them
  /** The pages that can be chosen: the active links of the main menu (with both titles) and a few more pages. The first one of a url wins. */
  async pageOptions(): Promise<PageOption[]> {
    const items = await this.navItems.createQueryBuilder('i').innerJoinAndSelect('i.group', 'g').where('i.isActive = true AND g.isActive = true').orderBy('g.sortOrder', 'ASC').addOrderBy('i.sortOrder', 'ASC').addOrderBy('i.id', 'ASC').getMany();
    const seen = new Set<string>();
    const out: PageOption[] = [];
    for (const i of items) {
      const url = i.url.trim();
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push({ url, titleAr: i.titleAr, titleEn: i.titleEn?.trim() || i.titleAr, group: { ar: i.group.titleAr, en: i.group.titleEn?.trim() || i.group.titleAr } });
    }
    for (const e of EXTRA_PAGES) if (!seen.has(e.url)) { seen.add(e.url); out.push(e); }
    return out;
  }

  private shortcutRows() {
    return this.repo.createQueryBuilder('s').where("s.category = 'shortcuts'").getMany();
  }

  /** What is saved now (one entry per slot, null when empty) and what can be chosen. A saved link that is no longer a menu page stays selectable. */
  async shortcuts() {
    const rows = await this.shortcutRows();
    const val = (k: string) => (rows.find((r) => r.key === k)?.value ?? '').trim();
    const items = Array.from({ length: SHORTCUT_SLOTS }, (_, n) => {
      const url = val(`item${n + 1}_link`);
      const titleAr = val(`item${n + 1}_title_ar`);
      return url && titleAr ? { url, titleAr, titleEn: val(`item${n + 1}_title_en`) || titleAr } : null;
    });
    const options = await this.pageOptions();
    for (const it of items) if (it && !options.some((o) => o.url === it.url)) options.push({ ...it, group: null });
    return { items, options };
  }

  /** Saves the chosen pages (`urls[n]` = the url of slot n + 1, null / '' = empty). Titles are taken from the page list, never typed. */
  async saveShortcuts(urls: (string | null)[], actor: AuthUser) {
    if (urls.length > SHORTCUT_SLOTS) throw new BadRequestException('عدد الروابط السريعة كبير');
    const { options } = await this.shortcuts();
    const rows = await this.shortcutRows();
    const chosen: (PageOption | null)[] = [];
    for (let n = 0; n < SHORTCUT_SLOTS; n++) {
      const url = (urls[n] ?? '').trim();
      if (!url) { chosen.push(null); continue; }
      const o = options.find((x) => x.url === url);
      if (!o) throw new BadRequestException('الصفحة المختارة غير موجودة في قائمة الصفحات');
      chosen.push(o);
    }
    const dup = chosen.filter((o): o is PageOption => !!o).map((o) => o.url).find((u, i, a) => a.indexOf(u) !== i);
    if (dup) throw new BadRequestException('لا يمكن اختيار الصفحة نفسها مرتين');
    const toSave: SiteSetting[] = [];
    const set = (key: string, value: string | null) => {
      const row = rows.find((r) => r.key === key);
      if (row) { row.value = value; toSave.push(row); } else toSave.push(this.repo.create({ category: 'shortcuts', key, value, valueType: 'text' }));
    };
    chosen.forEach((o, n) => {
      set(`item${n + 1}_title_ar`, o?.titleAr ?? null);
      set(`item${n + 1}_title_en`, o?.titleEn ?? null);
      set(`item${n + 1}_link`, o?.url ?? null);
    });
    await this.repo.save(toSave);
    await this.audit.log({ category: 'settings', action: 'update', description: 'تعديل الروابط السريعة للصفحة الرئيسية', actorId: actor.id, entityType: 'site_settings', details: { links: chosen.map((o) => o?.url ?? null) } });
    return this.shortcuts();
  }

  // ---------------------------------------------------------------- home hero: each slide can have a button to one of the site's pages
  private heroRows() {
    return this.repo.createQueryBuilder('s').where("s.category = 'hero'").getMany();
  }

  /** What is saved now (one entry per slide) and the pages that can be chosen. A saved link that is no longer a menu page stays selectable. */
  async heroButtons() {
    const rows = await this.heroRows();
    const val = (k: string) => (rows.find((r) => r.key === k)?.value ?? '').trim();
    const items = Array.from({ length: HERO_SLIDES }, (_, n) => ({ url: val(`slide${n + 1}_link`), textAr: val(`slide${n + 1}_button_ar`), textEn: val(`slide${n + 1}_button_en`) }));
    const options = await this.pageOptions();
    for (const it of items) if (it.url && !options.some((o) => o.url === it.url)) options.push({ url: it.url, titleAr: it.url, titleEn: it.url, group: null });
    return { items, options };
  }

  /** Saves the buttons: the page comes from the page list (never typed), the button text is free (empty text = the site's default wording). */
  async saveHeroButtons(items: { url?: string | null; textAr?: string | null; textEn?: string | null }[], actor: AuthUser) {
    const { options } = await this.heroButtons();
    const rows = await this.heroRows();
    const toSave: SiteSetting[] = [];
    const set = (key: string, value: string | null) => {
      const row = rows.find((r) => r.key === key);
      if (row) { row.value = value; toSave.push(row); } else toSave.push(this.repo.create({ category: 'hero', key, value, valueType: 'text' }));
    };
    for (let n = 0; n < HERO_SLIDES; n++) {
      const it = items[n] ?? {};
      const url = (it.url ?? '').trim();
      if (url && !options.some((o) => o.url === url)) throw new BadRequestException('\u0627\u0644\u0635\u0641\u062d\u0629 \u0627\u0644\u0645\u062e\u062a\u0627\u0631\u0629 \u063a\u064a\u0631 \u0645\u0648\u062c\u0648\u062f\u0629 \u0641\u064a \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0635\u0641\u062d\u0627\u062a');
      set(`slide${n + 1}_link`, url || null);
      set(`slide${n + 1}_button_ar`, url ? (it.textAr ?? '').trim() || null : null);
      set(`slide${n + 1}_button_en`, url ? (it.textEn ?? '').trim() || null : null);
    }
    await this.repo.save(toSave);
    await this.audit.log({ category: 'settings', action: 'update', description: '\u062a\u0639\u062f\u064a\u0644 \u0623\u0632\u0631\u0627\u0631 \u0634\u0631\u0627\u0626\u062d \u0627\u0644\u0634\u0631\u064a\u0637 \u0627\u0644\u0631\u0626\u064a\u0633\u064a', actorId: actor.id, entityType: 'site_settings', details: { links: Array.from({ length: HERO_SLIDES }, (_, n) => (items[n]?.url ?? '').trim() || null) } });
    return this.heroButtons();
  }

  /** { category: { key: typedValue } } – used by the public home endpoint. */
  async publicMap() {
    const rows = await this.repo.find();
    const out: Record<string, Record<string, any>> = {};
    for (const r of rows) {
      if (r.category === 'appointments') continue; // internal (date statuses), never sent to visitors
      (out[r.category] ??= {})[r.key] = this.typed(r);
      // hidden women services are not sent to visitors
      if (r.category === 'women' && r.key === WOMEN_MEMBERSHIP_KEY && r.value) {
        const m = readWomenMembership(r.value);
        out[r.category][r.key] = { ...m, services: m.services.filter((x) => x.isActive !== 'false') };
      }
      if (r.valueType === 'file') out[r.category][`${r.key}_url`] = this.storage.url(r.value);
    }
    return out;
  }
}
