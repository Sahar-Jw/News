import { validateEnv } from './env.validation';

const ok = { DB_HOST: 'db', DB_USER: 'u', DB_NAME: 'n', JWT_SECRET: 'x'.repeat(32) };

describe('validateEnv', () => {
  it('accepts a complete configuration and returns it unchanged', () => {
    expect(validateEnv(ok)).toBe(ok);
  });

  it.each(['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'])('refuses to start without %s', (key) => {
    expect(() => validateEnv({ ...ok, [key]: undefined })).toThrow(key);
    expect(() => validateEnv({ ...ok, [key]: '' })).toThrow(key);
  });

  it('lists every missing variable at once', () => {
    expect(() => validateEnv({})).toThrow(/DB_HOST, DB_USER, DB_NAME, JWT_SECRET/);
  });

  it('refuses a short JWT secret', () => {
    expect(() => validateEnv({ ...ok, JWT_SECRET: 'x'.repeat(31) })).toThrow(/at least 32/);
  });
});
