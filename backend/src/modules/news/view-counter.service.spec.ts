import { ViewCounterService } from './view-counter.service';

describe('ViewCounterService (SRS 13.4: one view per visitor per 30 minutes)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('counts the first open and ignores the same visitor opening it again', () => {
    const v = new ViewCounterService();
    expect(v.shouldCount(1, '1.1.1.1', 'UA')).toBe(true);
    expect(v.shouldCount(1, '1.1.1.1', 'UA')).toBe(false);
  });

  it('counts again after 30 minutes', () => {
    const now = jest.spyOn(Date, 'now');
    const v = new ViewCounterService();
    const t0 = 1_800_000_000_000;
    now.mockReturnValue(t0);
    v.shouldCount(1, 'ip', 'ua');
    now.mockReturnValue(t0 + 29 * 60_000);
    expect(v.shouldCount(1, 'ip', 'ua')).toBe(false);
    now.mockReturnValue(t0 + 30 * 60_000 + 1);
    expect(v.shouldCount(1, 'ip', 'ua')).toBe(true);
  });

  it('treats another article, address or browser as another visitor', () => {
    const v = new ViewCounterService();
    v.shouldCount(1, 'ip', 'ua');
    expect(v.shouldCount(2, 'ip', 'ua')).toBe(true);
    expect(v.shouldCount(1, 'other-ip', 'ua')).toBe(true);
    expect(v.shouldCount(1, 'ip', 'other-ua')).toBe(true);
  });

  it('copes with a missing user agent', () => {
    const v = new ViewCounterService();
    expect(v.shouldCount(1, 'ip', undefined as any)).toBe(true);
    expect(v.shouldCount(1, 'ip', undefined as any)).toBe(false);
  });
});
