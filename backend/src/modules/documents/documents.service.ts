import { asCoverLayout, coverFirst, pickCover } from '../../common/utils/cover';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { uploadLimits } from '../../common/upload-limits';
import { DOC_CODES, docCode, kindOfDocCode } from '../../common/content-categories';
import { AuthUser } from '../../common/types';
import { publicPage, paged } from '../../common/utils/pagination';
import { removedChanges } from '../audit/audit-snapshot';
import { AuditService } from '../audit/audit.service';
import { ContentStore, Rec, isActive, pick, s } from '../content/content.store';
import { byVisible, filterByCf, matches, pageRows } from '../content/mem';
import { FileStorageService, ATTACHMENT_BOX } from '../files/file-storage.service';
import { DOCUMENT_KINDS, DocumentKind, OFFICIAL_DOCUMENT_KINDS, SUBTYPES_OF_KIND } from './document.entity';
import { } from '../../common/constants';
import type { DocUploads } from './documents.controller';
import { CreateDocumentDto, DocumentsAdminQueryDto, PublicDocumentsQueryDto, UpdateDocumentDto } from './documents.dto';

/**
 * Official documents and the digital library: news rows whose main category is the kind (DOC_CIRCULAR, DOC_DECISION, DOC_LAW ...).
 * Title = Arabic title, body = Arabic summary, pdf = the file; number, issuer, date and the English texts live in `extra`.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly store: ContentStore,
    private readonly audit: AuditService,
    private readonly storage: FileStorageService,
  ) {}

  /** the stored sub-type when it belongs to the kind; laws without one count as plain "law"; other kinds have none */
  private subtypeOf(r: Rec): string | null {
    const kind = kindOfDocCode(r.code);
    const allowed = SUBTYPES_OF_KIND[kind];
    if (!allowed) return null;
    const v = s(r.x.subtype);
    return allowed.includes(v) ? v : kind === 'law' ? 'law' : null;
  }

  /** admin input → what is stored: only a sub-type that fits the kind is kept */
  private subtypeInput(kind: string, v: string | null | undefined) {
    if (v === undefined) return undefined;
    return v && SUBTYPES_OF_KIND[kind]?.includes(v) ? v : null;
  }

  private view(r: Rec) {
    return {
      id: r.id, kind: kindOfDocCode(r.code) as DocumentKind, subtype: this.subtypeOf(r), docNumber: s(r.x.docNumber), titleAr: r.title, titleEn: s(r.x.titleEn), summaryAr: r.body ?? '', summaryEn: s(r.x.summaryEn),
      issuerAr: s(r.x.issuerAr), issuerEn: s(r.x.issuerEn), docDate: (r.x.docDate ?? null) as string | null, file: (r.pdf ?? null) as string | null, fileUrl: r.pdf ? this.storage.url(r.pdf) : null, images: r.images ?? [], thumbnailLayout: asCoverLayout(r.x.thumbnailLayout), imageUrls: (r.images ?? []).map((p) => this.storage.url(p)), isActive: isActive(r),
      createdAt: r.createdAt, updatedAt: r.updatedAt,
    };
  }

  /** docDate newest first, undated last, then newest id first (what ORDER BY doc_date DESC NULLS LAST, id DESC did) */
  private static newest = (a: { docDate: string | null; id: number }, b: { docDate: string | null; id: number }) => {
    if (a.docDate !== b.docDate) {
      if (!a.docDate) return 1;
      if (!b.docDate) return -1;
      return a.docDate < b.docDate ? 1 : -1;
    }
    return b.id - a.id;
  };

  async list(q: DocumentsAdminQueryDto) {
    let rows = (await this.store.list(q.kind ? docCode(q.kind) : DOC_CODES)).map((r) => this.view(r));
    if (q.q) rows = rows.filter((d) => matches([d.titleAr, d.titleEn, d.docNumber], q.q!));
    rows = byVisible(rows, q.visible);
    // from / to = the date written on the document
    if (q.from) rows = rows.filter((d) => !!d.docDate && d.docDate >= q.from!.slice(0, 10));
    if (q.to) rows = rows.filter((d) => !!d.docDate && d.docDate <= q.to!.slice(0, 10));
    rows = filterByCf(rows, q.cf, { titleAr: (d) => [d.titleAr], titleEn: (d) => [d.titleEn], docNumber: (d) => [d.docNumber] });
    rows.sort(DocumentsService.newest);
    return pageRows(rows, q, (d) => d);
  }

  /** one record with both languages, for the edit window opened from the public pages */
  async adminOne(id: number) {
    const r = await this.store.get(id, DOC_CODES);
    if (!r) throw new NotFoundException('الوثيقة غير موجودة');
    return this.view(r);
  }

  async create(dto: CreateDocumentDto, files: DocUploads, actor: AuthUser) {
    const pdfFile = files?.file?.[0];
    const imageFiles = files?.images ?? [];
    if (!pdfFile && imageFiles.length === 0) throw new BadRequestException('يجب إرفاق ملف PDF أو صورة واحدة على الأقل');
    if (imageFiles.length > uploadLimits.imagesPerRecord) throw new BadRequestException('عدد الصور كبير جداً');
    const saved: string[] = [];
    try {
      const pdf = pdfFile ? await this.storage.savePdf(pdfFile, 'documents') : null;
      if (pdf) saved.push(pdf);
      const images = await this.storage.saveImages(imageFiles, 'documents', ATTACHMENT_BOX);
      saved.push(...images);
      const r = await this.store.create(docCode(dto.kind), {
        title: dto.titleAr.trim(), body: dto.summaryAr?.trim() || null, pdf, images: coverFirst(images, pickCover(dto.thumbnail || null, [], images)),
        x: {
          subtype: this.subtypeInput(dto.kind, dto.subtype) ?? null, docNumber: dto.docNumber?.trim() || null, titleEn: dto.titleEn?.trim() || null, summaryEn: dto.summaryEn?.trim() || null,
          issuerAr: dto.issuerAr?.trim() || null, issuerEn: dto.issuerEn?.trim() || null, docDate: dto.docDate ? dto.docDate.slice(0, 10) : null, isActive: dto.isActive ?? true, thumbnailLayout: asCoverLayout(dto.thumbnailLayout),
        },
      });
      await this.audit.log({ category: 'documents', action: 'create', description: `إضافة وثيقة: ${r.title}`, actorId: actor.id, entityType: 'documents', entityId: r.id });
      return this.view(r);
    } catch (e) {
      await this.storage.removeMany(saved); // nothing saved: do not leave orphan files
      throw e;
    }
  }

  async update(id: number, dto: UpdateDocumentDto, files: DocUploads, actor: AuthUser) {
    const cur = await this.store.get(id, DOC_CODES);
    if (!cur) throw new NotFoundException('الوثيقة غير موجودة');
    const pdfFile = files?.file?.[0];
    const imageFiles = files?.images ?? [];
    const existing = cur.images ?? [];
    const keep = dto.keepImages ?? existing;
    if (keep.some((p) => !existing.includes(p))) throw new BadRequestException('مسار صورة غير موجود في السجل');
    if (keep.length + imageFiles.length > uploadLimits.imagesPerRecord) throw new BadRequestException('عدد الصور كبير جداً');
    const dropPdf = !pdfFile && dto.removePdf === true;
    const hasPdf = !!pdfFile || (!!cur.pdf && !dropPdf);
    if (!hasPdf && keep.length + imageFiles.length === 0) throw new BadRequestException('يجب أن تحتوي الوثيقة على ملف PDF أو صورة واحدة على الأقل');
    const removed = existing.filter((p) => !keep.includes(p));
    const added: string[] = [];
    let newPdf: string | null = null;
    try {
      if (pdfFile) newPdf = await this.storage.savePdf(pdfFile, 'documents');
      added.push(...(await this.storage.saveImages(imageFiles, 'documents', ATTACHMENT_BOX)));
      const r = await this.store.update(id, {
        code: dto.kind !== undefined ? docCode(dto.kind) : undefined, title: dto.titleAr?.trim(), body: dto.summaryAr === undefined ? undefined : dto.summaryAr?.trim() || null,
        pdf: newPdf ?? (dropPdf ? null : undefined), images: dto.thumbnail !== undefined ? coverFirst([...keep, ...added], pickCover(dto.thumbnail || null, keep, added)) : [...keep, ...added],
        x: {
          subtype: dto.kind !== undefined || dto.subtype !== undefined ? this.subtypeInput(dto.kind ?? kindOfDocCode(cur.code), dto.subtype === undefined ? s(cur.x.subtype) : dto.subtype) : undefined,
          docNumber: dto.docNumber === undefined ? undefined : dto.docNumber?.trim() || null, titleEn: dto.titleEn === undefined ? undefined : dto.titleEn?.trim() || null,
          summaryEn: dto.summaryEn === undefined ? undefined : dto.summaryEn?.trim() || null, issuerAr: dto.issuerAr === undefined ? undefined : dto.issuerAr?.trim() || null,
          issuerEn: dto.issuerEn === undefined ? undefined : dto.issuerEn?.trim() || null, docDate: dto.docDate === undefined ? undefined : dto.docDate ? dto.docDate.slice(0, 10) : null, isActive: dto.isActive,
          thumbnailLayout: dto.thumbnailLayout === undefined ? undefined : asCoverLayout(dto.thumbnailLayout),
        },
      });
      await this.audit.log({ category: 'documents', action: 'update', description: `تعديل وثيقة: ${r!.title}`, actorId: actor.id, entityType: 'documents', entityId: id });
      await this.storage.removeMany([...removed, ...(newPdf || dropPdf ? [cur.pdf] : [])]);
      return this.view(r!);
    } catch (e) {
      await this.storage.removeMany([...added, ...(newPdf ? [newPdf] : [])]);
      throw e;
    }
  }

  async remove(id: number, actor: AuthUser) {
    return this.bulkRemove([id], actor);
  }

  async bulkRemove(ids: number[], actor: AuthUser) {
    const unique = [...new Set(ids)];
    const all = await this.store.list(DOC_CODES);
    const rows = unique.map((id) => all.find((r) => r.id === id)).filter((r): r is Rec => !!r);
    if (rows.length !== unique.length) throw new NotFoundException('بعض الوثائق غير موجودة'); // nothing is deleted
    await this.store.remove(unique);
    await this.storage.removeMany(rows.flatMap((r) => [r.pdf, ...(r.images ?? [])]));
    await this.audit.log({ category: 'documents', action: 'delete', description: `حذف ${rows.length} وثيقة`, actorId: actor.id, entityType: 'documents', details: { ids: unique }, changes: removedChanges('documents', rows.map((r) => this.view(r))) });
    return { deleted: rows.length };
  }

  // ---------------------------------------------------------------- public (active only)
  private card(r: Rec, en: boolean) {
    const d = this.view(r);
    return {
      id: d.id, kind: d.kind, subtype: d.subtype, docNumber: d.docNumber, docDate: d.docDate, issuer: pick(d.issuerAr, d.issuerEn, en), title: pick(d.titleAr, d.titleEn, en),
      summary: pick(d.summaryAr, d.summaryEn, en), fileUrl: d.fileUrl, cover: d.imageUrls[0] ?? null, images: d.imageUrls, coverLayout: d.thumbnailLayout,
    };
  }

  /** the codes a public request is about: one kind, the official ones, or every kind */
  private codesOf(kind?: string, scope?: string, kinds?: string) {
    const list = (kinds ?? '').split(',').map((k) => k.trim()).filter((k) => (DOCUMENT_KINDS as readonly string[]).includes(k));
    if (!kind && list.length) return list.map(docCode);
    return kind ? [docCode(kind)] : scope === 'official' ? OFFICIAL_DOCUMENT_KINDS.map(docCode) : DOC_CODES;
  }

  async publicList(q: PublicDocumentsQueryDto) {
    const p = publicPage(q, 12, 50);
    let rows = (await this.store.list(this.codesOf(q.kind, q.scope, q.kinds))).filter(isActive).map((r) => ({ r, d: this.view(r) }));
    if (q.subtype) rows = rows.filter(({ d }) => d.subtype === q.subtype);
    if (q.issuer?.trim()) rows = rows.filter(({ d }) => d.issuerAr === q.issuer!.trim() || d.issuerEn === q.issuer!.trim());
    if (q.from) rows = rows.filter(({ d }) => !!d.docDate && d.docDate >= q.from!.slice(0, 10));
    if (q.to) rows = rows.filter(({ d }) => !!d.docDate && d.docDate <= q.to!.slice(0, 10));
    if (q.q?.trim()) rows = rows.filter(({ d }) => matches([d.titleAr, d.titleEn, d.docNumber, d.summaryAr], q.q!));
    rows.sort((a, b) => DocumentsService.newest(a.d, b.d));
    if (q.sort === 'oldest') rows.reverse();
    const en = q.lang === 'en';
    return paged(rows.slice(p.skip, p.skip + p.limit).map(({ r }) => this.card(r, en)), rows.length, p);
  }

  /** Issuers of the visible documents (for the filter box of the public page). */
  async publicIssuers(lang: string, kind?: string, scope?: string) {
    const en = lang === 'en';
    const names = (await this.store.list(this.codesOf(kind, scope))).filter(isActive).filter((r) => s(r.x.issuerAr) !== '').map((r) => pick(r.x.issuerAr, r.x.issuerEn, en));
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, en ? 'en' : 'ar'));
  }

  /** Years that have at least one visible document (the year filter of the circulars / decisions pages), newest first. */
  async publicYears(kind?: string, scope?: string, kinds?: string) {
    const years = (await this.store.list(this.codesOf(kind, scope, kinds))).filter(isActive).map((r) => String(r.x.docDate ?? '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y));
    return [...new Set(years)].sort().reverse().map(Number);
  }

  /** How many visible documents each kind has (the type cards of the library). */
  async publicCounts() {
    const out: Record<string, number> = {};
    for (const r of (await this.store.list(DOC_CODES)).filter(isActive)) {
      const k = kindOfDocCode(r.code);
      out[k] = (out[k] ?? 0) + 1;
    }
    return out;
  }

  async publicOne(id: number, lang: string) {
    const r = await this.store.get(id, DOC_CODES);
    if (!r || !isActive(r)) throw new NotFoundException('الوثيقة غير موجودة');
    return { ...this.card(r, lang === 'en'), file: r.pdf ?? null, imageUrls: this.view(r).imageUrls };
  }
}
