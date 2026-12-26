import { SettingsService } from './settings.service';
import type { AuthUser } from '../../common/types';

const ACTOR = { id: 1, permissions: ['*'] } as unknown as AuthUser;

describe('SettingsService', () => {
  const makeService = () => {
    const qb = { where: jest.fn().mockReturnThis(), getCount: jest.fn().mockResolvedValue(0) };
    const repo = {
      findOne: jest.fn(),
      create: jest.fn((x) => x),
      save: jest.fn(async (x) => ({ id: 9, ...x })),
      createQueryBuilder: jest.fn(() => qb),
    };
    const audit = { log: jest.fn().mockResolvedValue(undefined) };
    const storage = {
      saveImage: jest.fn().mockResolvedValue('site/img.webp'),
      saveDocument: jest.fn().mockResolvedValue('women-services/form.pdf'),
      saveFavicon: jest.fn().mockResolvedValue('site/favicon.ico'),
      savePdf: jest.fn().mockResolvedValue('site/guide.pdf'),
      remove: jest.fn().mockResolvedValue(undefined),
      removeMany: jest.fn().mockResolvedValue(undefined),
      url: jest.fn((p: string | null) => (p ? `/api/files/${p}` : null)),
      resolveSafe: jest.fn(() => true),
    };
    const navItems = { find: jest.fn().mockResolvedValue([]) };
    const service = new SettingsService(repo as never, audit as never, storage as never, navItems as never);
    return { service, repo, storage, audit };
  };

  it('always forces kind="membership" when saving women committee services', async () => {
    const { service, repo } = makeService();
    const setting = { id: 5, category: 'women', key: 'women_membership', valueType: 'json', value: JSON.stringify({ services: [] }) };
    repo.findOne.mockResolvedValue(setting);

    const saved = await service.saveWomenService(
      null,
      { kind: 'certificate', nameAr: 'انتساب جديد', sortOrder: 1, isActive: true } as never,
      undefined,
      ACTOR,
    );

    expect(saved.services).toHaveLength(1);
    expect(saved.services[0].kind).toBe('membership');
    expect(saved.services[0].nameAr).toBe('انتساب جديد');
  });

  it('uses savePdf when uploading media.kit_identity_file', async () => {
    const { service, repo, storage } = makeService();
    const row = {
      id: 42,
      category: 'media',
      key: 'kit_identity_file',
      valueType: 'file',
      value: 'site/old-guide.pdf',
      updatedAt: new Date(),
    };
    repo.findOne.mockResolvedValue(row);
    const file = { originalname: 'guide.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-') } as Express.Multer.File;

    const res = await service.uploadFile(42, file, ACTOR);

    expect(storage.savePdf).toHaveBeenCalledWith(file, 'site');
    expect(storage.saveImage).not.toHaveBeenCalled();
    expect(storage.remove).toHaveBeenCalledWith('site/old-guide.pdf');
    expect(res.value).toBe('site/guide.pdf');
  });
});
