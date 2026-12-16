import { ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PERM } from '../../common/constants';
import { FilesController } from './files.controller';

function makeRes() {
  const headers: Record<string, string> = {};
  return {
    headers,
    headersSent: false,
    setHeader: jest.fn((k: string, v: string) => { headers[k] = v; }),
    sendFile: jest.fn((_abs: string, _opts: any, cb?: (err?: any) => void) => cb?.()),
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
}

function makeController(opts: { resolveSafe?: string | null; ownerId?: number | null } = {}) {
  const storage = {
    driver: 'local',
    resolveSafe: jest.fn().mockReturnValue(opts.resolveSafe === undefined ? '/safe/file.pdf' : opts.resolveSafe),
    isPrivate: jest.fn((rel: string) => rel.startsWith('private/')),
    variant: jest.fn().mockResolvedValue(null),
  };
  const audit = { log: jest.fn().mockResolvedValue(undefined) };
  const users = { findOne: jest.fn().mockResolvedValue(opts.ownerId ? { id: opts.ownerId } : null) };
  return { ctrl: new FilesController(storage as any, audit as any, users as any), storage, audit, users };
}

describe('FilesController private access', () => {
  it('returns 404 when resolveSafe rejects a path', async () => {
    const { ctrl } = makeController({ resolveSafe: null });
    const req: any = { query: {}, headers: {} };
    await expect(ctrl.serve('../etc/passwd', req, makeRes() as any)).rejects.toThrow(NotFoundException);
  });

  it('returns 401 for unauthenticated access to private files', async () => {
    const { ctrl } = makeController();
    const req: any = { query: {}, headers: {} };
    await expect(ctrl.serve('private/membership/a.pdf', req, makeRes() as any)).rejects.toThrow(UnauthorizedException);
  });

  it('returns 403 when user lacks permission for private/forms/ documents', async () => {
    const { ctrl } = makeController();
    const req: any = { query: {}, headers: {}, user: { id: 5, permissions: new Set([PERM.FORMS_SUBMISSIONS_READ]) } };
    await expect(ctrl.serve('private/forms/id-card.pdf', req, makeRes() as any)).rejects.toThrow(ForbiddenException);
  });

  it('allows private/forms/ when user holds both read and sensitive permissions', async () => {
    const { ctrl, audit } = makeController();
    const req: any = {
      query: {},
      headers: {},
      user: { id: 5, permissions: new Set([PERM.FORMS_SUBMISSIONS_READ, PERM.FORMS_SUBMISSIONS_SENSITIVE]) },
    };
    const res = makeRes();
    await ctrl.serve('private/forms/id-card.pdf', req, res as any);
    expect(res.headers['Cache-Control']).toBe('private, no-store');
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
    expect(res.headers['Content-Disposition']).toBe('attachment');
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ category: 'files', action: 'private.download', actorId: 5 }));
  });

  it('enforces ownership on personal CV files when lacking USERS_CV_DOWNLOAD', async () => {
    const { ctrl } = makeController({ ownerId: 42 });
    const other: any = { query: {}, headers: {}, user: { id: 99, permissions: new Set() } };
    await expect(ctrl.serve('private/cv/u42.pdf', other, makeRes() as any)).rejects.toThrow(ForbiddenException);

    const owner: any = { query: {}, headers: {}, user: { id: 42, permissions: new Set() } };
    const res = makeRes();
    await ctrl.serve('private/cv/u42.pdf', owner, res as any);
    expect(res.sendFile).toHaveBeenCalled();
  });

  it('serves public files anonymously without audit logging', async () => {
    const { ctrl, audit } = makeController();
    const req: any = { query: {}, headers: {} };
    const res = makeRes();
    await ctrl.serve('news/12345678-1234-1234-1234-1234567890ab.jpg', req, res as any);
    expect(res.sendFile).toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(res.headers['X-Content-Type-Options']).toBe('nosniff');
  });
});
