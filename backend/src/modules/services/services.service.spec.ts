import { BadRequestException } from '@nestjs/common';
import { ServicesService } from './services.service';

const actor = { id: 1, email: 'admin@example.test', fullName: 'Admin', roleId: 1, permissions: new Set<string>() };
const file = { originalname: 'new.jpg', buffer: Buffer.from('image'), size: 5 } as Express.Multer.File;

function makeService() {
  const current = {
    id: 4, code: 'service', title: 'Service', body: null, images: ['services/first.jpg', 'services/second.jpg'],
    pdf: null, finishAt: null, x: { kind: 'other', isActive: true }, createdAt: new Date(), updatedAt: new Date(),
  };
  const store = {
    get: jest.fn().mockResolvedValue(current),
    update: jest.fn(async (_id: number, patch: Record<string, any>) => ({
      ...current, ...patch, images: patch.images ?? current.images, x: { ...current.x, ...patch.x },
    })),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const storage = {
    url: jest.fn((path: string | null) => path ? `/api/files/${path}` : null),
    saveImage: jest.fn().mockResolvedValue('services/new.jpg'),
    saveDocument: jest.fn(),
    remove: jest.fn().mockResolvedValue(undefined),
    removeMany: jest.fn().mockResolvedValue(undefined),
  };
  return { service: new ServicesService(store as any, audit as any, storage as any), store, storage };
}

describe('ServicesService image galleries', () => {
  it('returns every saved service image while keeping imageUrl as the legacy cover', () => {
    const { service } = makeService();
    const result = service.present({
      id: 4, code: 'service', title: 'Service', body: null, images: ['services/first.jpg', 'services/second.jpg'],
      pdf: null, finishAt: null, x: {}, createdAt: new Date(), updatedAt: new Date(),
    });

    expect(result.imageUrl).toBe('/api/files/services/first.jpg');
    expect(result.imageUrls).toEqual(['/api/files/services/first.jpg', '/api/files/services/second.jpg']);
  });

  it('keeps selected existing images, appends uploads and removes only discarded images', async () => {
    const { service, store, storage } = makeService();
    await service.update(4, { keepImageIndexes: '1' }, { images: [file] }, actor);

    expect(store.update).toHaveBeenCalledWith(4, expect.objectContaining({
      images: ['services/second.jpg', 'services/new.jpg'],
    }));
    expect(storage.removeMany).toHaveBeenCalledWith(['services/first.jpg']);
  });

  it('rejects invalid keep indexes and cleans up uploaded files', async () => {
    const { service, store, storage } = makeService();
    await expect(service.update(4, { keepImageIndexes: '5' }, { images: [file] }, actor)).rejects.toThrow(BadRequestException);
    expect(store.update).not.toHaveBeenCalled();
    expect(storage.removeMany).toHaveBeenCalledWith(['services/new.jpg']);
  });
});
