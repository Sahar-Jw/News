import { clearTtlCaches, ttlCache } from './ttl-cache';

describe('ttlCache', () => {
  afterEach(() => { jest.restoreAllMocks(); clearTtlCaches(); });

  it('loads once per key while the entry is fresh', async () => {
    const get = ttlCache<number>(1000);
    const load = jest.fn().mockResolvedValue(7);
    expect(await get('a', load)).toBe(7);
    expect(await get('a', load)).toBe(7);
    expect(load).toHaveBeenCalledTimes(1);
    await get('b', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('lets concurrent misses for the same key share one query', async () => {
    const get = ttlCache<string>(1000);
    let release!: (v: string) => void;
    const load = jest.fn(() => new Promise<string>((r) => { release = r; }));
    const both = Promise.all([get('k', load), get('k', load)]);
    release('x');
    expect(await both).toEqual(['x', 'x']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reloads after the time to live has passed', async () => {
    const now = jest.spyOn(Date, 'now');
    const get = ttlCache<number>(1000);
    const load = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    now.mockReturnValue(0);
    expect(await get('k', load)).toBe(1);
    now.mockReturnValue(999);
    expect(await get('k', load)).toBe(1);
    now.mockReturnValue(1001);
    expect(await get('k', load)).toBe(2);
  });

  it('does not keep a failed load, so the next call tries again', async () => {
    const get = ttlCache<number>(1000);
    const load = jest.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(5);
    await expect(get('k', load)).rejects.toThrow('db down');
    expect(await get('k', load)).toBe(5);
  });

  it('clearTtlCaches() empties every cache (called after any admin write)', async () => {
    const get = ttlCache<number>(60_000);
    const load = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await get('k', load)).toBe(1);
    clearTtlCaches();
    expect(await get('k', load)).toBe(2);
  });

  it('drops the oldest entry when it is full', async () => {
    const get = ttlCache<string>(60_000, 2);
    const load = jest.fn(async () => 'v');
    await get('a', load); await get('b', load); await get('c', load); // "a" is evicted
    load.mockClear();
    await get('b', load); await get('c', load);
    expect(load).not.toHaveBeenCalled();
    await get('a', load);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
