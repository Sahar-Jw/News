import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtAuthGuard, invalidateSessionUser } from './jwt-auth.guard';

function makeCtx(req: any, isPublic = false) {
  const reflector = { getAllAndOverride: jest.fn().mockReturnValue(isPublic) } as unknown as Reflector;
  const ctx = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { reflector, ctx };
}

function makeGuard(opts: { verify?: jest.Mock; findOne?: jest.Mock; roleCodes?: Set<string>; isPublic?: boolean }) {
  const req: any = { headers: {}, cookies: {} };
  const { reflector, ctx } = makeCtx(req, opts.isPublic ?? false);
  const jwt = { verifyAsync: opts.verify ?? jest.fn() };
  const perms = { getRoleCodes: jest.fn().mockResolvedValue(opts.roleCodes ?? new Set(['news.read'])) };
  const users = { findOne: opts.findOne ?? jest.fn() };
  const guard = new JwtAuthGuard(reflector, jwt as any, perms as any, users as any);
  return { guard, req, ctx, jwt, perms, users };
}

describe('JwtAuthGuard', () => {
  beforeEach(() => invalidateSessionUser());

  it('rejects anonymous requests on protected routes', async () => {
    const { guard, ctx } = makeGuard({});
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('allows anonymous requests on @Public routes without attaching req.user', async () => {
    const { guard, ctx, req } = makeGuard({ isPublic: true });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(req.user).toBeUndefined();
  });

  it('pins HS256 and attaches req.user with role permissions for active users', async () => {
    const activeUser = { id: 7, email: 'a@b.test', fullName: 'Admin', roleId: 2, isActive: true, passwordChangedAt: null };
    const { guard, ctx, req, jwt, users } = makeGuard({
      verify: jest.fn().mockResolvedValue({ sub: 7, iat: 1000 }),
      findOne: jest.fn().mockResolvedValue(activeUser),
      roleCodes: new Set(['news.read', 'news.update']),
    });
    req.headers.authorization = 'Bearer tok123';

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(jwt.verifyAsync).toHaveBeenCalledWith('tok123', { algorithms: ['HS256'] });
    expect(users.findOne).toHaveBeenCalledTimes(1);
    expect(req.user).toEqual({
      id: 7,
      email: 'a@b.test',
      fullName: 'Admin',
      roleId: 2,
      permissions: new Set(['news.read', 'news.update']),
    });
  });

  it('reads JWT from access_token cookie and caches the DB lookup until invalidated', async () => {
    const user = { id: 9, email: 'c@d.test', fullName: 'Editor', roleId: 3, isActive: true, passwordChangedAt: null };
    const findOne = jest.fn().mockResolvedValue(user);
    const verify = jest.fn().mockResolvedValue({ sub: 9, iat: 2000 });
    const { guard, ctx, req } = makeGuard({ verify, findOne });
    req.cookies.access_token = 'cookie-jwt';

    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledTimes(1);

    invalidateSessionUser(9);
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
    expect(findOne).toHaveBeenCalledTimes(2);
  });

  it('rejects inactive or deleted users', async () => {
    const { guard, ctx, req } = makeGuard({
      verify: jest.fn().mockResolvedValue({ sub: 11, iat: 1000 }),
      findOne: jest.fn().mockResolvedValue({ id: 11, isActive: false }),
    });
    req.headers.authorization = 'Bearer tok';
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects tokens issued before passwordChangedAt', async () => {
    const changedAt = new Date('2026-12-01T12:00:00Z');
    const before = Math.floor(changedAt.getTime() / 1000) - 10;
    const { guard, ctx, req } = makeGuard({
      verify: jest.fn().mockResolvedValue({ sub: 12, iat: before }),
      findOne: jest.fn().mockResolvedValue({ id: 12, isActive: true, passwordChangedAt: changedAt }),
    });
    req.headers.authorization = 'Bearer old-tok';
    await expect(guard.canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('rejects invalid tokens on protected routes but ignores them on @Public routes', async () => {
    const bad = makeGuard({ verify: jest.fn().mockRejectedValue(new Error('expired')) });
    bad.req.headers.authorization = 'Bearer bad';
    await expect(bad.guard.canActivate(bad.ctx)).rejects.toThrow(UnauthorizedException);

    const pub = makeGuard({ verify: jest.fn().mockRejectedValue(new Error('expired')), isPublic: true });
    pub.req.headers.authorization = 'Bearer bad';
    await expect(pub.guard.canActivate(pub.ctx)).resolves.toBe(true);
    expect(pub.req.user).toBeUndefined();
  });
});
