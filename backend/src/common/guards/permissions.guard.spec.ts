import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { PermissionsGuard } from './permissions.guard';

function setup(required: string[] | undefined, user?: { id: number; permissions: Set<string> }) {
  const reflector: any = { getAllAndOverride: jest.fn().mockReturnValue(required) };
  const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
  const req: any = { user, method: 'DELETE', originalUrl: '/api/admin/news/9?x=1' };
  const ctx: any = { getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => req }) };
  return { guard: new PermissionsGuard(reflector, audit), ctx, audit };
}

describe('PermissionsGuard (server-side RBAC)', () => {
  it('lets a route without @Permissions through', async () => {
    expect(await setup(undefined).guard.canActivate(setup(undefined).ctx)).toBe(true);
    const s = setup([]);
    expect(await s.guard.canActivate(s.ctx)).toBe(true);
  });

  it('answers 401 when nobody is signed in', async () => {
    const s = setup(['news.delete']);
    await expect(s.guard.canActivate(s.ctx)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('passes when the user holds ANY of the listed permissions', async () => {
    const s = setup(['news.delete', 'news.update'], { id: 1, permissions: new Set(['news.update']) });
    expect(await s.guard.canActivate(s.ctx)).toBe(true);
    expect(s.audit.log).not.toHaveBeenCalled();
  });

  it('answers 403 and writes a security audit entry (without the query string) when none is held', async () => {
    const s = setup(['news.delete'], { id: 5, permissions: new Set(['news.read']) });
    await expect(s.guard.canActivate(s.ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(s.audit.log).toHaveBeenCalledWith(expect.objectContaining({
      category: 'security',
      action: 'permission_denied',
      actorId: 5,
      details: { method: 'DELETE', path: '/api/admin/news/9', required: ['news.delete'] },
    }));
  });
});
