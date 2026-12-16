import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Language, NewsStatus, PERM, SpecialCategory, createPermissionFor } from '../../common/constants';
import { NewsService } from './news.service';

function makeService() {
  const qb: any = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getRawOne: jest.fn().mockResolvedValue(null),
  };
  const repo = {
    createQueryBuilder: jest.fn().mockReturnValue(qb),
    create: jest.fn((x) => ({ ...x })),
    save: jest.fn(async (x) => ({ ...x, id: 101 })),
    findOne: jest.fn(async ({ where: { id } }) => ({
      id, title: 'Saved', mainCategory: 'news', subcategory: null, topics: [], images: ['news/img1.jpg'],
      pdf: 'news/doc1.pdf', pdfs: ['news/doc1.pdf'], status: NewsStatus.PUBLISHED, language: Language.AR,
    })),
  };
  const storage = {
    saveImages: jest.fn().mockResolvedValue(['news/img1.jpg']),
    savePdf: jest.fn().mockResolvedValue('news/doc1.pdf'),
    removeMany: jest.fn().mockResolvedValue(undefined),
    url: jest.fn((p: string) => `/api/files/${p}`),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const albums = { syncSafely: jest.fn().mockResolvedValue(undefined) };
  const svc = new NewsService(repo as any, storage as any, audit as any, albums as any);
  return { svc, repo, storage, audit, albums };
}

const actorWith = (...perms: string[]) => ({ id: 1, email: 'a@b.test', fullName: 'Admin', roleId: 1, permissions: new Set(perms) });
const fakeFile = (name: string) => ({ originalname: name, buffer: Buffer.from('x'), size: 1 }) as Express.Multer.File;

describe('NewsService.create with files', () => {
  it('saves images and PDFs, logs audit, syncs gallery album, and returns URLs', async () => {
    const { svc, storage, audit, albums } = makeService();
    const actor = actorWith(createPermissionFor('news'), PERM.NEWS_CATEGORY_CREATE);
    const out = await svc.create(
      { title: '  Hello  ', mainCategory: 'news', body: '<p>Hi</p><script>alert(1)</script>' } as any,
      [fakeFile('a.jpg')],
      actor,
      [fakeFile('a.pdf')],
    );
    expect(storage.saveImages).toHaveBeenCalledTimes(1);
    expect(storage.savePdf).toHaveBeenCalledTimes(1);
    expect(storage.removeMany).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ category: 'news', action: 'create', entityId: 101 }));
    expect(albums.syncSafely).toHaveBeenCalledWith(101);
    expect(out.imageUrls).toEqual(['/api/files/news/img1.jpg']);
    expect(out.pdfUrls).toEqual(['/api/files/news/doc1.pdf']);
  });

  it('rolls back saved images when PDF saving fails', async () => {
    const { svc, storage, repo } = makeService();
    storage.savePdf.mockRejectedValue(new BadRequestException('bad pdf'));
    const actor = actorWith(createPermissionFor('news'), PERM.NEWS_CATEGORY_CREATE);
    await expect(
      svc.create({ title: 'T', mainCategory: 'news' } as any, [fakeFile('a.jpg')], actor, [fakeFile('bad.pdf')]),
    ).rejects.toThrow(BadRequestException);
    expect(storage.removeMany).toHaveBeenCalledWith(['news/img1.jpg']);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('rolls back both images and PDFs when saving the DB record fails', async () => {
    const { svc, storage, repo } = makeService();
    repo.save.mockRejectedValue(new Error('db down'));
    const actor = actorWith(createPermissionFor('news'), PERM.NEWS_CATEGORY_CREATE);
    await expect(
      svc.create({ title: 'T', mainCategory: 'news' } as any, [fakeFile('a.jpg')], actor, [fakeFile('a.pdf')]),
    ).rejects.toThrow('db down');
    expect(storage.removeMany).toHaveBeenCalledWith(['news/img1.jpg', 'news/doc1.pdf']);
  });

  it('rejects PDF attachments on special sections', async () => {
    const { svc, storage } = makeService();
    const actor = actorWith(createPermissionFor(SpecialCategory.TEAM));
    await expect(
      svc.create({ title: 'T', section: SpecialCategory.TEAM } as any, [], actor, [fakeFile('a.pdf')]),
    ).rejects.toThrow(BadRequestException);
    expect(storage.saveImages).not.toHaveBeenCalled();
    expect(storage.savePdf).not.toHaveBeenCalled();
  });

  it('rejects creating without the matching section permission', async () => {
    const { svc, storage } = makeService();
    const actor = actorWith(PERM.NEWS_CATEGORY_CREATE);
    await expect(svc.create({ title: 'T', mainCategory: 'news' } as any, [], actor, [])).rejects.toThrow(ForbiddenException);
    expect(storage.saveImages).not.toHaveBeenCalled();
  });

  it('rejects an invalid finishAt date', async () => {
    const { svc } = makeService();
    const actor = actorWith(createPermissionFor('news'));
    await expect(svc.create({ title: 'T', mainCategory: 'news', finishAt: 'not-a-date' } as any, [], actor, [])).rejects.toThrow(BadRequestException);
  });
});
