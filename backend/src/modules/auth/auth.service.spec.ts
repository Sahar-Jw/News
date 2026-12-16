import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

function makeService() {
  const qb: any = {
    addSelect: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
  };
  const users = { createQueryBuilder: jest.fn().mockReturnValue(qb), findOne: jest.fn() };
  const roles = { findOne: jest.fn() };
  const refreshTokens = {
    findOne: jest.fn(),
    create: jest.fn((x) => ({ ...x })),
    save: jest.fn(async (x) => x),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    delete: jest.fn().mockResolvedValue({ affected: 0 }),
  };
  const resets = { findOne: jest.fn(), create: jest.fn((x) => x), save: jest.fn(), delete: jest.fn(), update: jest.fn() };
  const jwt = { signAsync: jest.fn().mockResolvedValue('signed-jwt') };
  const config = { get: jest.fn((_k: string, d?: any) => d) };
  const audit = { log: jest.fn().mockResolvedValue(undefined), markHandled: jest.fn() };
  const perms = { getRoleCodes: jest.fn().mockResolvedValue(new Set(['news.read'])) };
  const storage = { url: jest.fn((p: string) => `/api/files/${p}`) };
  const mail = { send: jest.fn().mockResolvedValue(undefined) };

  const svc = new AuthService(
    users as any,
    roles as any,
    resets as any,
    refreshTokens as any,
    mail as any,
    jwt as any,
    config as any,
    audit as any,
    perms as any,
    storage as any,
  );
  return { svc, qb, users, refreshTokens, jwt, audit };
}

describe('AuthService login & refresh', () => {
  it('rejects wrong password and logs login.failed', async () => {
    const { svc, qb, audit } = makeService();
    const hash = await bcrypt.hash('CorrectPass1!', 4);
    qb.getOne.mockResolvedValue({ id: 1, email: 'a@b.test', passwordHash: hash, isActive: true, roleId: 1 });
    await expect(svc.login({ email: 'a@b.test', password: 'wrong' })).rejects.toThrow(UnauthorizedException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'login.failed' }));
  });

  it('rejects inactive account even with the right password', async () => {
    const { svc, qb, audit } = makeService();
    const hash = await bcrypt.hash('CorrectPass1!', 4);
    qb.getOne.mockResolvedValue({ id: 2, email: 'a@b.test', passwordHash: hash, isActive: false, roleId: 1 });
    await expect(svc.login({ email: 'a@b.test', password: 'CorrectPass1!' })).rejects.toThrow(ForbiddenException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'login.inactive', actorId: 2 }));
  });

  it('logs in an active user and stores only a hashed refresh token', async () => {
    const { svc, qb, refreshTokens } = makeService();
    const hash = await bcrypt.hash('CorrectPass1!', 4);
    qb.getOne.mockResolvedValue({
      id: 3, fullName: 'Admin', email: 'a@b.test', passwordHash: hash, isActive: true, roleId: 1,
      role: { id: 1, code: 'admin', nameAr: 'مدير', nameEn: 'Admin' }, city: null,
    });
    const res = await svc.login({ email: 'a@b.test', password: 'CorrectPass1!' });
    expect(res.accessToken).toBe('signed-jwt');
    expect(res.refresh.token).toBeTruthy();
    expect(refreshTokens.save).toHaveBeenCalledWith(expect.objectContaining({ userId: 3, tokenHash: expect.not.stringContaining(res.refresh.token) }));
  });

  it('rotates a valid refresh token and claims the old one first', async () => {
    const { svc, refreshTokens, users } = makeService();
    refreshTokens.findOne.mockResolvedValue({
      id: 10, userId: 3, familyId: 'fam-1', createdAt: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 60_000), revokedAt: null,
    });
    users.findOne.mockResolvedValue({ id: 3, fullName: 'Admin', email: 'a@b.test', isActive: true, roleId: 1, passwordChangedAt: null, role: null, city: null });
    const res = await svc.refresh('raw-token');
    expect(refreshTokens.update).toHaveBeenCalledWith({ id: 10, revokedAt: expect.anything() }, { revokedAt: expect.any(Date) });
    expect(res.refresh?.token).toBeTruthy();
    expect(res.accessToken).toBe('signed-jwt');
  });

  it('revokes the entire token family on reuse outside the grace window', async () => {
    const { svc, refreshTokens, audit } = makeService();
    refreshTokens.findOne.mockResolvedValue({
      id: 11, userId: 3, familyId: 'fam-2', createdAt: new Date(Date.now() - 120_000), expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 60_000),
    });
    await expect(svc.refresh('old-token')).rejects.toThrow(UnauthorizedException);
    expect(refreshTokens.update).toHaveBeenCalledWith({ familyId: 'fam-2', revokedAt: expect.anything() }, { revokedAt: expect.any(Date) });
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'session.revoked', details: { reason: 'token_reuse' } }));
  });

  it('allows concurrent refresh within the grace window without replacing the cookie', async () => {
    const { svc, refreshTokens, users } = makeService();
    refreshTokens.findOne.mockResolvedValue({
      id: 12, userId: 3, familyId: 'fam-3', createdAt: new Date(Date.now() - 5000), expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(Date.now() - 1000),
    });
    users.findOne.mockResolvedValue({ id: 3, fullName: 'Admin', email: 'a@b.test', isActive: true, roleId: 1, passwordChangedAt: null, role: null, city: null });
    const res = await svc.refresh('just-rotated');
    expect(res.refresh).toBeNull();
    expect(res.accessToken).toBe('signed-jwt');
  });

  it('revokes the family if the password changed after the session began', async () => {
    const { svc, refreshTokens, users, audit } = makeService();
    refreshTokens.findOne.mockResolvedValue({
      id: 13, userId: 3, familyId: 'fam-4', createdAt: new Date('2026-12-01T10:00:00Z'), expiresAt: new Date(Date.now() + 60_000), revokedAt: null,
    });
    users.findOne.mockResolvedValue({ id: 3, isActive: true, passwordChangedAt: new Date('2026-12-01T12:00:00Z') });
    await expect(svc.refresh('stale-token')).rejects.toThrow(UnauthorizedException);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'session.revoked', details: { reason: 'account_changed' } }));
  });
});
