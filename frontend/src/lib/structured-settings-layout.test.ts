import { describe, expect, it } from 'vitest';
import { HUBS, resolveHub } from '@/lib/hubs-meta';
import { HUB_GROUPS } from '@/lib/setting-groups';
import { buildSectionLayout, isHiddenSetting, pairRows, type SettingRow, type StructuredTabKey } from '@/lib/structured-settings-layout';

const row = (id: number, category: string, key: string, valueType = 'text', value: unknown = ''): SettingRow => ({
  id,
  category,
  key,
  valueType,
  value,
});

describe('hubs & groups navigation', () => {
  it('assigns every hub to at most one balanced group without orphans', () => {
    const grouped = HUB_GROUPS.flatMap((g) => g.keys);
    expect(new Set(grouped).size).toBe(grouped.length);
    for (const h of HUBS) expect(grouped).toContain(h.key);
  });

  it('removes the empty media general settings tab and preserves legacy redirects', () => {
    const media = HUBS.find((h) => h.key === 'media')!;
    expect(media.tabs.some((t) => t.key === 'settings')).toBe(false);
    expect(resolveHub('media', 'settings')).toEqual({ hub: 'media', tab: 'kit' });
    expect(resolveHub('identity', 'settings')).toEqual({ hub: 'identity', tab: 'branding' });
    expect(resolveHub('medical', 'settings')).toEqual({ hub: 'medical', tab: 'info' });
    expect(resolveHub('pages', 'faqs')).toEqual({ hub: 'faq', tab: 'faqs' });
  });
});

describe('structured-settings layout & deduplication', () => {
  it('pairs Arabic and English keys side by side and strips language suffix labels', () => {
    const items = pairRows([
      row(1, 'branding', 'site_name_ar', 'text', 'غرفة'),
      row(2, 'branding', 'site_name_en', 'text', 'Chamber'),
      row(3, 'branding', 'logo', 'file', 'logo.png'),
    ]);
    expect(items).toHaveLength(2);
    const pair = items.find((i) => i.baseKey === 'site_name');
    expect(pair?.kind).toBe('pair');
    if (pair?.kind === 'pair') {
      expect(pair.ar.id).toBe(1);
      expect(pair.en.id).toBe(2);
      expect(pair.labelEn).not.toMatch(/\(English\)$/i);
    }
  });

  it('excludes dead, unused, and duplicated settings from every structured tab', () => {
    const sample: SettingRow[] = [
      row(1, 'branding', 'site_name_ar'),
      row(2, 'branding', 'company_name_ar'),
      row(3, 'branding', 'founded_date'),
      row(4, 'appearance', 'primary_color', 'color'),
      row(5, 'appearance', 'footer_background', 'color'),
      row(6, 'appearance', 'default_service_icon'),
      row(7, 'labels', 'read_more_ar'),
      row(8, 'footer', 'tagline_ar'),
      row(9, 'sections_home', 'hero_title_ar'),
      row(10, 'sections_home', 'about_eyebrow_ar'),
      row(11, 'sections_home', 'medical_eyebrow_en'),
      row(12, 'about', 'visible', 'boolean'),
      row(13, 'chairman', 'visible', 'boolean'),
      row(14, 'promo', 'visible', 'boolean'),
      row(15, 'one_stop', 'slider_visible', 'boolean'),
      row(16, 'one_stop', 'hours_ar'),
      row(17, 'one_stop', 'days_en'),
      row(18, 'one_stop', 'notice_ar'),
      row(19, 'women', 'footer_color', 'color'),
      row(20, 'women', 'footer_text_ar'),
      row(21, 'women', 'rights_en'),
      row(22, 'women', 'primary_color', 'color'),
      row(23, 'hero', 'slide1_image', 'file'),
      row(24, 'sections_home', 'hero_eyebrow_en'),
      row(25, 'sections_home', 'breaking_title_en'),
      row(26, 'sections_home', 'ads_title_en'),
    ];

    const hiddenExpected = [2, 3, 5, 6, 7, 8, 9, 16, 17, 19, 20, 21, 24, 25, 26];
    for (const id of hiddenExpected) {
      const r = sample.find((x) => x.id === id)!;
      expect(isHiddenSetting(r.category, r.key)).toBe(true);
    }

    const tabs: StructuredTabKey[] = [
      'identity.branding',
      'home.hero',
      'home.about',
      'home.chairman',
      'home.merchant',
      'home.banner',
      'home.sections',
      'services.settings',
      'women.settings',
    ];
    const shownIdsByTab = (tab: StructuredTabKey) => {
      const { cards } = buildSectionLayout(tab, sample);
      return cards.flatMap((c) => c.items.flatMap((i) => (i.kind === 'pair' ? [i.ar.id, i.en.id] : [i.row.id])));
    };

    for (const t of tabs) {
      const shown = shownIdsByTab(t);
      for (const id of hiddenExpected) expect(shown).not.toContain(id);
    }
    // visibility switches must only appear in HomeOrderEditor (`orderRows` of `home.sections`), never inside the content cards
    expect(shownIdsByTab('home.about')).not.toContain(12);
    expect(shownIdsByTab('home.chairman')).not.toContain(13);
    expect(shownIdsByTab('home.banner')).not.toContain(14);
    expect(shownIdsByTab('home.merchant')).not.toContain(15);
    expect(buildSectionLayout('home.sections', sample).orderRows.map((r) => r.id)).toEqual([12, 13, 14, 15]);
    expect(shownIdsByTab('identity.branding')).toEqual([1, 4]);
    expect(shownIdsByTab('services.settings')).toEqual([18]);
    expect(shownIdsByTab('women.settings')).toEqual([22]);
    expect(shownIdsByTab('home.hero')).toEqual([23]);
    // every section with a heading has its texts in "Sections & order"; the hero, ticker and ads do not
    expect(shownIdsByTab('home.sections')).toEqual([10, 11]);
  });
});
