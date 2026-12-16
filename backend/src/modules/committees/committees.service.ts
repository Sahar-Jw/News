import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Not, Repository } from 'typeorm';
import { CC, RESERVED_CATEGORY_CODES } from '../../common/content-categories';
import { AuthUser } from '../../common/types';
import { escapeLike, sanitizeRichText } from '../../common/utils/text';
import { parseYoutubeId } from '../../common/utils/youtube';
import { removedChanges } from '../audit/audit-snapshot';
import { AuditService } from '../audit/audit.service';
import { ContentLinksService } from '../content-links/content-links.service';
import { ContentStore, Rec, isActive, pick, s, sortOf } from '../content/content.store';
import { by, byVisible, filterByCf, matches, pageRows } from '../content/mem';
import { FileStorageService } from '../files/file-storage.service';
import { Gallery, galleryCoverPath } from '../gallery/gallery.entity';
import { newsCategoryLabel } from '../../common/news-categories';
import { News } from '../news/news.entity';
import { SiteSetting } from '../settings/site-setting.entity';
import { applyEligibility } from '../news/news.eligibility';
import { ActivityKind, CommitteeGroup, CommitteeKind, MemberRole } from './committee.entity';
import { MemberRolesService, RoleScope } from '../member-roles/member-roles.service';
import { Matcher, committeeMatcher, personMatcher, sameName } from '../../common/utils/name-match';
import { mentionedNews, mergeNews } from '../news/news-mentions';
import { CommitteeAdminQueryDto, CreateActivityDto, CreateCommitteeDto, CreateMemberDto, UpdateActivityDto, UpdateCommitteeDto, UpdateMemberDto } from './committees.dto';

const tags = (v: string | null) => (v ?? '').split(/[,،\n]/).map((x) => x.trim()).filter(Boolean);
const today = () => new Date().toISOString().slice(0, 10);

const COMMITTEE_CODES = [CC.COMMITTEE, CC.WOMEN_COMMITTEE] as string[];
const committeeCode = (kind: string) => (kind === 'women' ? CC.WOMEN_COMMITTEE : CC.COMMITTEE);
const groupOf = (r: Rec): CommitteeGroup => (r.x.group === 'specialized' ? 'specialized' : 'sectoral');
const kindOfCode = (code: string): CommitteeKind => (code === CC.WOMEN_COMMITTEE ? 'women' : 'sector');
/** which positions list a committee's members use: the women committee has its own, every other committee shares one */
const roleScope = (c: Rec): RoleScope => (c.code === CC.WOMEN_COMMITTEE ? 'women' : 'committee');
const ACTIVITY_CODES = [CC.COMMITTEE_MEETING, CC.COMMITTEE_VISIT, CC.COMMITTEE_RECOMMENDATION, CC.COMMITTEE_OUTPUT, CC.COMMITTEE_EVENT, CC.COMMITTEE_INITIATIVE, CC.COMMITTEE_SUCCESS] as string[];
const activityCode = (kind: string) => `COMMITTEE_${kind.toUpperCase()}`;
/**
 * Start / end date of an initiative or activity.
 *  - the start date is the first day, the end date (optional) the last: no end date = a one-day item
 *  - an end date needs a start date and cannot be before it
 *  - a success story has no end date (and never a future date, see storyDate)
 */
const normDates = (kind: string, start?: string | null, end?: string | null): { eventDate: string | null; endDate: string | null } => {
  const eventDate = storyDate(kind, start);
  let endDate = kind === 'success' || !end ? null : end.slice(0, 10);
  if (endDate && !eventDate) throw new BadRequestException('أدخل تاريخ البدء قبل تاريخ الانتهاء');
  if (endDate && eventDate && endDate < eventDate) throw new BadRequestException('تاريخ الانتهاء لا يمكن أن يسبق تاريخ البدء');
  if (endDate === eventDate) endDate = null; // same day = one-day item
  return { eventDate, endDate };
};
type ActivityStatus = 'upcoming' | 'ongoing' | 'finished' | null;
/** upcoming: starts later · ongoing: started and not over (a one-day item is "ongoing" on its day) · finished: over, or archived by hand */
const activityStatus = (kind: string, start: string | null, end: string | null, archived: boolean, t: string): ActivityStatus => {
  if (kind === 'success') return null;
  if (archived) return 'finished';
  if (!start) return null;
  if (start > t) return 'upcoming';
  return (end ?? start) >= t ? 'ongoing' : 'finished';
};
/** A success story is never upcoming: it has no date, or a date that is today or earlier. */
const storyDate = (kind: string, d?: string | null) => { const v = d ? d.slice(0, 10) : null; return kind === 'success' && v && v > today() ? null : v; };
const activityKind = (code: string) => code.replace(/^COMMITTEE_/, '').toLowerCase() as ActivityKind;

/** newest first, undated activities first (what ORDER BY event_date DESC does in PostgreSQL), then newest id first */
const newestFirst = (a: { eventDate: string | null; id: number }, b: { eventDate: string | null; id: number }) => {
  if (a.eventDate !== b.eventDate) {
    if (a.eventDate === null) return -1;
    if (b.eventDate === null) return 1;
    return a.eventDate < b.eventDate ? 1 : -1;
  }
  return b.id - a.id;
};

/**
 * Committees: every part is a news row. A committee is COMMITTEE (or WOMEN_COMMITTEE for the businesswomen one); its members are
 * COMMITTEE_MEMBER rows and its meetings / visits / recommendations / initiatives COMMITTEE_MEETING ... rows, each pointing to the
 * committee through `extra.parentId`. Linked news (content_links) and photo albums (galleries.committee_id) point to the committee's news id.
 */
@Injectable()
export class CommitteesService {
  constructor(
    private readonly store: ContentStore,
    @InjectRepository(News) private readonly news: Repository<News>,
    @InjectRepository(Gallery) private readonly galleries: Repository<Gallery>,
    @InjectRepository(SiteSetting) private readonly settings: Repository<SiteSetting>,
    private readonly links: ContentLinksService,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
    private readonly roles: MemberRolesService,
  ) {}

  // ---------------------------------------------------------------- presenters
  private view(r: Rec) {
    return {
      id: r.id, kind: kindOfCode(r.code), group: groupOf(r), nameAr: r.title, nameEn: s(r.x.nameEn), summaryAr: r.body ?? '', summaryEn: s(r.x.summaryEn),
      dutiesAr: s(r.x.dutiesAr), dutiesEn: s(r.x.dutiesEn), chairNameAr: s(r.x.chairNameAr), chairNameEn: s(r.x.chairNameEn),
      activityTagsAr: s(r.x.activityTagsAr), activityTagsEn: s(r.x.activityTagsEn), logo: r.images[0] ?? null, logoUrl: this.storage.url(r.images[0] ?? null),
      sortOrder: sortOf(r), isActive: isActive(r), createdAt: r.createdAt, updatedAt: r.updatedAt,
    };
  }
  present(r: Rec) {
    const { logo, ...v } = this.view(r);
    void logo;
    return v;
  }
  private memberView(r: Rec) {
    return { id: r.id, committeeId: Number(r.x.parentId), role: (r.x.role ?? 'member') as MemberRole, nameAr: r.title, nameEn: s(r.x.nameEn), titleAr: s(r.x.titleAr), titleEn: s(r.x.titleEn), photoUrl: this.storage.url(r.images[0] ?? null), sortOrder: sortOf(r) };
  }
  private activityView(r: Rec) {
    return {
      id: r.id, committeeId: Number(r.x.parentId), kind: activityKind(r.code), titleAr: r.title, titleEn: s(r.x.titleEn),
      bodyAr: r.body ?? '', bodyEn: s(r.x.bodyEn), goalsAr: s(r.x.goalsAr), goalsEn: s(r.x.goalsEn),
      resultsAr: s(r.x.resultsAr), resultsEn: s(r.x.resultsEn), eventDate: (r.x.eventDate ?? null) as string | null, endDate: (r.x.endDate ?? null) as string | null,
      subtitleAr: s(r.x.subtitleAr), subtitleEn: s(r.x.subtitleEn), eventType: (r.x.eventType ?? null) as string | null, archived: r.x.archived === true, imageUrl: this.storage.url(r.images[0] ?? null),
    };
  }

  /** The businesswomen committee is a single page: only one committee of that kind can exist. */
  private async assertNoOtherWomen(exceptId?: number) {
    const others = (await this.store.list(CC.WOMEN_COMMITTEE)).filter((r) => r.id !== exceptId);
    if (others.length) throw new BadRequestException('لجنة سيدات الأعمال مضافة مسبقاً، ويمكن إضافة لجنة واحدة فقط. عدّل اللجنة الحالية بدلاً من إضافة جديدة');
  }

  private async mustFind(id: number) {
    const c = await this.store.get(id, COMMITTEE_CODES);
    if (!c) throw new NotFoundException('اللجنة غير موجودة');
    return c;
  }
  private async membersOf(id: number) {
    return (await this.store.list(CC.COMMITTEE_MEMBER)).filter((m) => Number(m.x.parentId) === id).sort(by((m) => sortOf(m), (m) => m.id));
  }
  /**
   * The chair of a committee is its member whose position is "chair" (one per committee): his / her name is copied into the committee
   * (chairNameAr / chairNameEn), which every public page and filter already reads. `cleared`: the chair member was removed or got another
   * position, so a committee left without a chair shows none. A committee that never had a chair member keeps the name typed before.
   */
  private async syncChair(committeeId: number, cleared = false) {
    const chair = (await this.membersOf(committeeId)).find((m) => m.x.role === 'chair');
    if (chair) await this.store.update(committeeId, { x: { chairNameAr: chair.title, chairNameEn: s(chair.x.nameEn) || null } });
    else if (cleared) await this.store.update(committeeId, { x: { chairNameAr: null, chairNameEn: null } });
  }

  /** one chair per committee */
  private async assertSingleChair(committeeId: number, role: string | undefined, exceptMemberId?: number) {
    if (role !== 'chair') return;
    const other = (await this.membersOf(committeeId)).find((m) => m.x.role === 'chair' && m.id !== exceptMemberId);
    if (other) throw new BadRequestException(`يوجد رئيس للجنة مسبقاً (${other.title}). لا يمكن إضافة أكثر من رئيس واحد، غيّر منصب الرئيس الحالي أولاً.`);
  }

  private async activitiesOf(id: number) {
    return (await this.store.list(ACTIVITY_CODES)).filter((a) => Number(a.x.parentId) === id).map((a) => ({ r: a, v: this.activityView(a) })).sort((a, b) => newestFirst(a.v, b.v));
  }

  // ---------------------------------------------------------------- committees of a person (board members page)
  /**
   * The committees a person belongs to: his / her name (Arabic or English) is a member row of the committee or its chair name.
   * Names are compared loosely (common/utils/name-match.ts: same first + last name, titles / diacritics / spelling variants ignored).
   * `onlyActive` (public pages) leaves out committees that are switched off.
   */
  async committeesOfPerson(names: (string | null | undefined)[], onlyActive: boolean, lang = 'ar') {
    // the same person written a little differently (a missing middle name, a title, another spelling of a letter) is still the same person
    const wanted = names.map((n) => String(n ?? '').trim()).filter((n) => n.length >= 3);
    if (!wanted.length) return [];
    const same = (candidate: unknown) => wanted.some((w) => sameName(w, candidate));
    const [committees, members] = await Promise.all([this.store.list(COMMITTEE_CODES), this.store.list(CC.COMMITTEE_MEMBER)]);
    const out: { id: number; kind: CommitteeKind; name: string; role: string }[] = [];
    for (const c of committees) {
      if (onlyActive && !isActive(c)) continue;
      const v = this.view(c);
      const asChair = same(v.chairNameAr) || same(v.chairNameEn);
      const m = members.find((x) => Number(x.x.parentId) === c.id && (same(x.title) || same(s(x.x.nameEn))));
      if (!asChair && !m) continue;
      out.push({ id: c.id, kind: v.kind, name: pick(v.nameAr, v.nameEn, lang === 'en'), role: asChair ? 'chair' : String(m!.x.role ?? 'member') });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  // ---------------------------------------------------------------- admin: committees
  async list(q: CommitteeAdminQueryDto) {
    let rows = (await this.store.list(q.kind ? committeeCode(q.kind) : COMMITTEE_CODES)).map((r) => this.view(r));
    if (q.q) rows = rows.filter((c) => matches([c.nameAr, c.nameEn, c.chairNameAr], q.q!));
    rows = filterByCf(byVisible(rows, q.visible), q.cf, { nameAr: (c) => [c.nameAr], nameEn: (c) => [c.nameEn], chairNameAr: (c) => [c.chairNameAr] });
    rows.sort(by((c) => c.sortOrder, (c) => c.id));
    return pageRows(rows, q, ({ logo, ...c }) => (void logo, c));
  }

  /** Everything the admin editor needs for one committee. */
  async full(id: number) {
    const c = await this.mustFind(id);
    const [members, activities, newsIds] = await Promise.all([this.membersOf(id), this.activitiesOf(id), this.links.newsIdsOf('committee', id)]);
    const linked = newsIds.length ? await this.news.find({ where: { id: In(newsIds) }, select: ['id', 'title', 'publishAt'], order: { publishAt: 'DESC' } }) : [];
    return { ...this.present(c), members: members.map((m) => this.memberView(m)), activities: activities.map((a) => a.v), news: linked.map((n) => ({ id: n.id, title: n.title, publishAt: n.publishAt })) };
  }

  async create(dto: CreateCommitteeDto, logo: Express.Multer.File | undefined, actor: AuthUser) {
    if (dto.kind === 'women') await this.assertNoOtherWomen();
    const path = logo ? await this.storage.saveImage(logo, 'committees', 800) : null;
    try {
      const r = await this.store.create(committeeCode(dto.kind), {
        title: dto.nameAr.trim(), body: dto.summaryAr?.trim() || null, images: path ? [path] : [],
        x: {
          nameEn: dto.nameEn?.trim() || null, summaryEn: dto.summaryEn?.trim() || null, dutiesAr: sanitizeRichText(dto.dutiesAr), dutiesEn: sanitizeRichText(dto.dutiesEn),
          activityTagsAr: dto.activityTagsAr?.trim() || null, activityTagsEn: dto.activityTagsEn?.trim() || null, group: dto.group ?? 'sectoral',
          sortOrder: dto.sortOrder ?? 0, isActive: dto.isActive ?? true,
        },
      });
      await this.audit.log({ category: 'committees', action: 'create', description: `إضافة لجنة: ${r.title}`, actorId: actor.id, entityType: 'committees', entityId: r.id });
      return this.present(r);
    } catch (e) {
      await this.storage.remove(path);
      throw e;
    }
  }

  async update(id: number, dto: UpdateCommitteeDto, logo: Express.Multer.File | undefined, actor: AuthUser) {
    const cur = await this.mustFind(id);
    if (dto.kind === 'women' && cur.code !== CC.WOMEN_COMMITTEE) await this.assertNoOtherWomen(id); // turning a sector committee into the women one
    const newPath = logo ? await this.storage.saveImage(logo, 'committees', 800) : null;
    const oldPath = cur.images[0] ?? null;
    try {
      const nz = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
      const rich = (v: string | null | undefined) => (v === undefined ? undefined : sanitizeRichText(v));
      const r = await this.store.update(id, {
        code: dto.kind !== undefined ? committeeCode(dto.kind) : undefined, title: dto.nameAr?.trim(), body: nz(dto.summaryAr),
        images: newPath ? [newPath] : dto.removeLogo ? [] : undefined,
        x: {
          nameEn: nz(dto.nameEn), summaryEn: nz(dto.summaryEn), dutiesAr: rich(dto.dutiesAr), dutiesEn: rich(dto.dutiesEn),
          activityTagsAr: nz(dto.activityTagsAr), activityTagsEn: nz(dto.activityTagsEn), group: dto.group, sortOrder: dto.sortOrder, isActive: dto.isActive,
        },
      });
      await this.audit.log({ category: 'committees', action: 'update', description: `تعديل لجنة: ${r!.title}`, actorId: actor.id, entityType: 'committees', entityId: id });
      if (oldPath && oldPath !== (r!.images[0] ?? null)) await this.storage.remove(oldPath);
      return this.present(r!);
    } catch (e) {
      await this.storage.remove(newPath);
      throw e;
    }
  }

  async remove(id: number, actor: AuthUser) {
    return this.bulkRemove([id], actor);
  }

  async bulkRemove(ids: number[], actor: AuthUser) {
    const unique = [...new Set(ids)];
    const all = await this.store.list(COMMITTEE_CODES);
    const rows = unique.map((id) => all.find((r) => r.id === id)).filter((r): r is Rec => !!r);
    if (rows.length !== unique.length) throw new NotFoundException('بعض اللجان غير موجودة'); // nothing is deleted
    const parts = (await this.store.list([CC.COMMITTEE_MEMBER, ...ACTIVITY_CODES])).filter((p) => unique.includes(Number(p.x.parentId)));
    await this.store.remove([...unique, ...parts.map((p) => p.id)]); // members and activities go with it
    await this.links.removeAllOf('committee', unique);
    await this.storage.removeMany([...rows.map((r) => r.images[0] ?? null), ...parts.map((p) => p.images[0] ?? null)]);
    await this.audit.log({ category: 'committees', action: 'delete', description: `حذف ${rows.length} من اللجان`, actorId: actor.id, entityType: 'committees', details: { ids: unique }, changes: removedChanges('committees', rows.map((r) => this.view(r))) });
    return { deleted: rows.length };
  }

  // ---------------------------------------------------------------- admin: members
  async addMember(committeeId: number, dto: CreateMemberDto, photo: Express.Multer.File | undefined, actor: AuthUser) {
    const c = await this.mustFind(committeeId);
    await this.roles.assertKey(roleScope(c), dto.role);
    await this.assertSingleChair(committeeId, dto.role);
    const path = photo ? await this.storage.saveImage(photo, 'committees', 600) : null;
    try {
      const r = await this.store.create(CC.COMMITTEE_MEMBER, {
        title: dto.nameAr.trim(), images: path ? [path] : [],
        x: { parentId: committeeId, role: dto.role, nameEn: dto.nameEn?.trim() || null, titleAr: dto.titleAr?.trim() || null, titleEn: dto.titleEn?.trim() || null, sortOrder: dto.sortOrder ?? 0 },
      });
      if (dto.role === 'chair') await this.syncChair(committeeId);
      await this.audit.log({ category: 'committees', action: 'update', description: `إضافة عضو إلى لجنة ${c.title}: ${r.title}`, actorId: actor.id, entityType: 'committee_members', entityId: r.id });
      return this.memberView(r);
    } catch (e) {
      await this.storage.remove(path);
      throw e;
    }
  }

  async updateMember(id: number, dto: UpdateMemberDto, photo: Express.Multer.File | undefined, actor: AuthUser) {
    const cur = await this.store.get(id, CC.COMMITTEE_MEMBER);
    if (!cur) throw new NotFoundException('العضو غير موجود');
    if (dto.role !== undefined) await this.roles.assertKey(roleScope(await this.mustFind(Number(cur.x.parentId))), dto.role);
    await this.assertSingleChair(Number(cur.x.parentId), dto.role, id);
    const newPath = photo ? await this.storage.saveImage(photo, 'committees', 600) : null;
    const oldPath = cur.images[0] ?? null;
    try {
      const nz = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
      const r = await this.store.update(id, {
        title: dto.nameAr?.trim(), images: newPath ? [newPath] : dto.removePhoto ? [] : undefined,
        x: { role: dto.role, nameEn: nz(dto.nameEn), titleAr: nz(dto.titleAr), titleEn: nz(dto.titleEn), sortOrder: dto.sortOrder },
      });
      if (cur.x.role === 'chair' || r!.x.role === 'chair') await this.syncChair(Number(cur.x.parentId), cur.x.role === 'chair');
      await this.audit.log({ category: 'committees', action: 'update', description: `تعديل عضو لجنة: ${r!.title}`, actorId: actor.id, entityType: 'committee_members', entityId: id });
      if (oldPath && oldPath !== (r!.images[0] ?? null)) await this.storage.remove(oldPath);
      return this.memberView(r!);
    } catch (e) {
      await this.storage.remove(newPath);
      throw e;
    }
  }

  async removeMember(id: number, actor: AuthUser) {
    const m = await this.store.get(id, CC.COMMITTEE_MEMBER);
    if (!m) throw new NotFoundException('العضو غير موجود');
    await this.store.remove([id]);
    await this.storage.remove(m.images[0] ?? null);
    if (m.x.role === 'chair') await this.syncChair(Number(m.x.parentId), true);
    await this.audit.log({ category: 'committees', action: 'update', description: `حذف عضو لجنة: ${m.title}`, actorId: actor.id, entityType: 'committee_members', entityId: id });
    return { deleted: 1 };
  }

  // ---------------------------------------------------------------- admin: activities
  /** the optional fields of an activity as stored in `extra` (undefined = leave as it is) */
  private activityExtras(dto: CreateActivityDto | UpdateActivityDto) {
    const nz = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() || null);
    return { subtitleAr: nz(dto.subtitleAr), subtitleEn: nz(dto.subtitleEn), eventType: dto.eventType === undefined ? undefined : dto.eventType || null, archived: dto.archived };
  }

  async addActivity(committeeId: number, dto: CreateActivityDto, image: Express.Multer.File | undefined, actor: AuthUser) {
    const c = await this.mustFind(committeeId);
    const path = image ? await this.storage.saveImage(image, 'committees') : null;
    try {
      const r = await this.store.create(activityCode(dto.kind), {
        title: dto.titleAr.trim(), body: sanitizeRichText(dto.bodyAr), images: path ? [path] : [],
        x: {
          parentId: committeeId, titleEn: dto.titleEn?.trim() || null, bodyEn: sanitizeRichText(dto.bodyEn),
          goalsAr: sanitizeRichText(dto.goalsAr), goalsEn: sanitizeRichText(dto.goalsEn),
          resultsAr: sanitizeRichText(dto.resultsAr), resultsEn: sanitizeRichText(dto.resultsEn),
          ...normDates(dto.kind, dto.eventDate, dto.endDate), ...this.activityExtras(dto), archived: dto.archived ?? false,
        },
      });
      await this.audit.log({ category: 'committees', action: 'update', description: `إضافة نشاط إلى لجنة ${c.title}: ${r.title}`, actorId: actor.id, entityType: 'committee_activities', entityId: r.id });
      return this.activityView(r);
    } catch (e) {
      await this.storage.remove(path);
      throw e;
    }
  }

  async updateActivity(id: number, dto: UpdateActivityDto, image: Express.Multer.File | undefined, actor: AuthUser) {
    const cur = await this.store.get(id, ACTIVITY_CODES);
    if (!cur) throw new NotFoundException('النشاط غير موجود');
    // dates: only recomputed when one of them (or the kind) is sent; what is not sent keeps its stored value
    const touched = dto.eventDate !== undefined || dto.endDate !== undefined || dto.kind !== undefined;
    const dates = touched
      ? normDates(
        dto.kind ?? activityKind(cur.code),
        dto.eventDate === undefined ? (cur.x.eventDate as string | null) ?? null : dto.eventDate,
        dto.endDate === undefined ? (cur.x.endDate as string | null) ?? null : dto.endDate,
      )
      : { eventDate: undefined, endDate: undefined };
    const newPath = image ? await this.storage.saveImage(image, 'committees') : null;
    const oldPath = cur.images[0] ?? null;
    try {
      const r = await this.store.update(id, {
        code: dto.kind !== undefined ? activityCode(dto.kind) : undefined, title: dto.titleAr?.trim(), body: dto.bodyAr === undefined ? undefined : sanitizeRichText(dto.bodyAr),
        images: newPath ? [newPath] : dto.removeImage ? [] : undefined,
        x: {
          titleEn: dto.titleEn === undefined ? undefined : dto.titleEn?.trim() || null, bodyEn: dto.bodyEn === undefined ? undefined : sanitizeRichText(dto.bodyEn),
          goalsAr: dto.goalsAr === undefined ? undefined : sanitizeRichText(dto.goalsAr),
          goalsEn: dto.goalsEn === undefined ? undefined : sanitizeRichText(dto.goalsEn),
          resultsAr: dto.resultsAr === undefined ? undefined : sanitizeRichText(dto.resultsAr),
          resultsEn: dto.resultsEn === undefined ? undefined : sanitizeRichText(dto.resultsEn),
          ...dates, ...this.activityExtras(dto),
        },
      });
      await this.audit.log({ category: 'committees', action: 'update', description: `تعديل نشاط لجنة: ${r!.title}`, actorId: actor.id, entityType: 'committee_activities', entityId: id });
      if (oldPath && oldPath !== (r!.images[0] ?? null)) await this.storage.remove(oldPath);
      return this.activityView(r!);
    } catch (e) {
      await this.storage.remove(newPath);
      throw e;
    }
  }

  async removeActivity(id: number, actor: AuthUser) {
    const a = await this.store.get(id, ACTIVITY_CODES);
    if (!a) throw new NotFoundException('النشاط غير موجود');
    await this.store.remove([id]);
    await this.storage.remove(a.images[0] ?? null);
    await this.audit.log({ category: 'committees', action: 'update', description: `حذف نشاط لجنة: ${a.title}`, actorId: actor.id, entityType: 'committee_activities', entityId: id });
    return { deleted: 1 };
  }

  // ---------------------------------------------------------------- admin: linked news
  /** Find news by title to attach (already linked ones are left out). */
  async searchNews(committeeId: number, q: string) {
    await this.mustFind(committeeId);
    const linked = await this.links.newsIdsOf('committee', committeeId);
    const qb = this.news.createQueryBuilder('n').select(['n.id', 'n.title', 'n.publishAt']).orderBy('n.publishAt', 'DESC', 'NULLS LAST').addOrderBy('n.id', 'DESC').take(10);
    qb.andWhere('n.mainCategory NOT IN (:...res)', { res: RESERVED_CATEGORY_CODES });
    if (q.trim()) qb.andWhere('n.title ILIKE :like', { like: `%${escapeLike(q.trim())}%` });
    if (linked.length) qb.andWhere('n.id NOT IN (:...linked)', { linked });
    return (await qb.getMany()).map((n) => ({ id: n.id, title: n.title, publishAt: n.publishAt }));
  }

  async linkNews(committeeId: number, newsIds: number[], actor: AuthUser) {
    const c = await this.mustFind(committeeId);
    const found = await this.news.find({ where: { id: In(newsIds), mainCategory: Not(In(RESERVED_CATEGORY_CODES)) }, select: ['id'] });
    await this.links.link('committee', committeeId, found.map((n) => Number(n.id)));
    await this.audit.log({ category: 'committees', action: 'update', description: `ربط أخبار باللجنة: ${c.title}`, actorId: actor.id, entityType: 'committees', entityId: committeeId, details: { newsIds } });
    return { linked: found.length };
  }

  async unlinkNews(committeeId: number, newsIds: number[], actor: AuthUser) {
    const c = await this.mustFind(committeeId);
    await this.links.unlink('committee', committeeId, newsIds);
    await this.audit.log({ category: 'committees', action: 'update', description: `فك ربط أخبار عن اللجنة: ${c.title}`, actorId: actor.id, entityType: 'committees', entityId: committeeId, details: { newsIds } });
    return { unlinked: newsIds.length };
  }

  // ---------------------------------------------------------------- public (active only)
  private card(r: Rec, en: boolean) {
    const c = this.view(r);
    return {
      id: c.id, kind: c.kind, group: c.group, name: pick(c.nameAr, c.nameEn, en), summary: pick(c.summaryAr, c.summaryEn, en), chairName: pick(c.chairNameAr, c.chairNameEn, en),
      tags: tags((en && c.activityTagsEn) || c.activityTagsAr || null), logoUrl: c.logoUrl,
    };
  }

  /** Sector committees with the "find my committee by business activity" search. Women kind has its own page. */
  async publicList(lang: string, q?: string, includeWomen = false) {
    let rows = (await this.store.list(includeWomen ? COMMITTEE_CODES : CC.COMMITTEE)).filter(isActive).map((r) => ({ r, c: this.view(r) }));
    if (q?.trim()) rows = rows.filter(({ c }) => matches([c.nameAr, c.nameEn, c.activityTagsAr, c.activityTagsEn, c.summaryAr], q));
    rows.sort((a, b) => by((x: { c: { sortOrder: number; id: number } }) => x.c.sortOrder, (x) => x.c.id)(a, b));
    return rows.map(({ r }) => this.card(r, lang === 'en'));
  }

  /** The businesswomen committee page (first active committee of kind "women"). */
  async publicWomen(lang: string) {
    const c = (await this.store.list(CC.WOMEN_COMMITTEE)).filter(isActive).sort(by((r) => sortOf(r), (r) => r.id))[0];
    if (!c) throw new NotFoundException('اللجنة غير موجودة');
    const categorySetting = await this.settings.findOne({ where: { category: 'women', key: `news_category_${lang === 'en' ? 'en' : 'ar'}` } });
    // the fixed media-center category "Businesswomen Committee News" always lands on this page, besides the category set in Settings
    const categories = lang === 'en'
      ? [...new Set([categorySetting?.value || 'Businesswomen', newsCategoryLabel('women', 'en')])]
      : [...new Set([categorySetting?.value || 'سيدات الأعمال', newsCategoryLabel('women', 'ar'), 'سيدات الأعمال', 'سيدات أعمال', 'سيدات الاعمال', 'سيدات اعمال'])];
    return this.detail(c, lang, categories);
  }

  async publicOne(id: number, lang: string) {
    const c = await this.store.get(id, COMMITTEE_CODES);
    if (!c || !isActive(c)) throw new NotFoundException('اللجنة غير موجودة');
    return this.detail(c, lang);
  }

  private async detail(c: Rec, lang: string, newsCategories?: string[]) {
    const en = lang === 'en';
    const [members, acts, newsIds] = await Promise.all([this.membersOf(c.id), this.activitiesOf(c.id), this.links.newsIdsOf('committee', c.id)]);
    const rank = await this.roles.ranker(roleScope(c)); // the order of the page's positions list (Settings)
    const t = today();
    const act = ({ r, v }: { r: Rec; v: ReturnType<CommitteesService['activityView']> }) => ({
      id: v.id, kind: v.kind, title: pick(v.titleAr, v.titleEn, en), body: pick(r.body, r.x.bodyEn, en),
      goals: pick(r.x.goalsAr, r.x.goalsEn, en), results: pick(r.x.resultsAr, r.x.resultsEn, en),
      subtitle: pick(v.subtitleAr, v.subtitleEn, en), eventType: v.eventType, archived: v.archived, image: v.imageUrl,
      eventDate: v.eventDate, endDate: v.endDate, status: activityStatus(v.kind, v.eventDate, v.endDate, v.archived, t),
      // not over yet (upcoming or ongoing): what the home page and the "current" tabs show
      upcoming: ['upcoming', 'ongoing'].includes(activityStatus(v.kind, v.eventDate, v.endDate, v.archived, t) ?? ''),
    });
    // the committee's news: linked by hand + (women page) its categories + any news that mentions the committee's name or one of its
    // members / its chair. Names need not be written exactly as saved (see common/utils/name-match.ts).
    let base: News[] = [];
    if (newsIds.length || newsCategories?.length) {
      const qb = this.news.createQueryBuilder('n').select(['n.id', 'n.title', 'n.excerpt', 'n.images', 'n.publishAt']);
      qb.where(new Brackets((b) => {
        if (newsIds.length) b.where('n.id IN (:...newsIds)', { newsIds });
        if (newsCategories?.length) b.orWhere('(n.mainCategory IN (:...newsCategories) AND n.mainCategory NOT IN (:...reserved))', { newsCategories, reserved: RESERVED_CATEGORY_CODES });
      }));
      applyEligibility(qb, 'n', { lang: en ? 'en' : 'ar', authenticated: false });
      qb.orderBy('n.publishAt', 'DESC').addOrderBy('n.id', 'DESC').take(30);
      base = await qb.getMany();
    }
    const cv = this.view(c);
    const matchers = [
      committeeMatcher(cv.nameAr), committeeMatcher(cv.nameEn), personMatcher(cv.chairNameAr), personMatcher(cv.chairNameEn),
      ...members.flatMap((m) => [personMatcher(m.title), personMatcher(m.x.nameEn)]),
    ].filter((m): m is Matcher => !!m);
    const mentioned = matchers.length ? await mentionedNews(this.news, matchers, { lang: en ? 'en' : 'ar' }) : [];
    const merged = mergeNews(base, mentioned, 40);
    // the same card fields as the main site's news cards (category, subcategory, views, video flag ...) so the women page can show the very same card
    const full = merged.length ? await this.news.find({ where: { id: In(merged.map((n) => n.id)) }, select: ['id', 'subject', 'mainCategory', 'subcategory', 'topics', 'rating', 'language', 'viewCount', 'youtubeUrl'] }) : [];
    const fullById = new Map(full.map((f) => [f.id, f]));
    const newsList = merged.map((n) => {
      const f = fullById.get(n.id);
      return {
        id: n.id, title: n.title, excerpt: n.excerpt ?? '', image: this.storage.url((n.images ?? [])[0] ?? null), publishAt: n.publishAt,
        subject: f?.subject ?? null, mainCategory: f?.mainCategory ?? '', subcategory: f?.subcategory ?? null, topics: Array.isArray(f?.topics) ? f!.topics : [],
        images: (n.images ?? []).map((i) => this.storage.url(i)), rating: f?.rating ?? null, language: f?.language ?? (en ? 'en' : 'ar'), viewCount: f?.viewCount ?? 0, hasVideo: !!f?.youtubeUrl,
      };
    });
    const albums = await this.galleries.find({ where: { committeeId: c.id }, order: { id: 'DESC' }, take: 96 });
    const title = (g: (typeof albums)[number]) => (en && g.titleEn) || g.titleAr;
    // an item can hold pictures and a video: it is a card in the photos tab when it has pictures and a card in the videos tab when it has a video
    const coverOf = (g: (typeof albums)[number], youtubeId: string | null) => {
      const rel = galleryCoverPath(g);
      return rel ? this.storage.url(rel) : youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/mqdefault.jpg` : null;
    };
    const gallery = albums.filter((g) => (g.images ?? []).length > 0).slice(0, 48).map((g) => ({ id: g.id, title: title(g), cover: coverOf(g, parseYoutubeId(g.youtubeUrl)), coverLayout: galleryCoverPath(g) ? g.thumbnailLayout ?? null : null, count: (g.images ?? []).length, hasVideo: !!parseYoutubeId(g.youtubeUrl) }));
    const videos = albums.flatMap((g) => {
      const youtubeId = parseYoutubeId(g.youtubeUrl);
      return youtubeId ? [{ id: g.id, title: title(g), youtubeId, cover: coverOf(g, youtubeId), coverLayout: galleryCoverPath(g) ? g.thumbnailLayout ?? null : null, count: (g.images ?? []).length }] : [];
    });
    const byKind = (k: ActivityKind) => acts.filter((a) => a.v.kind === k).map(act);
    return {
      ...this.card(c, en), duties: pick(c.x.dutiesAr, c.x.dutiesEn, en),
      members: [...members].sort((a, b) => rank(a.x.role) - rank(b.x.role)).map((m) => ({ id: m.id, role: m.x.role, name: pick(m.title, m.x.nameEn, en), title: pick(m.x.titleAr, m.x.titleEn, en), photoUrl: this.storage.url(m.images[0] ?? null) })),
      meetings: byKind('meeting'),
      visits: byKind('visit'),
      recommendations: byKind('recommendation'),
      outputs: byKind('output'),
      events: byKind('event'),
      initiatives: byKind('initiative'),
      successStories: byKind('success'),
      news: newsList,
      gallery,
      videos,
    };
  }
}
