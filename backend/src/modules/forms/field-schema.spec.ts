import { BadRequestException } from '@nestjs/common';
import { CONTEXT_TYPES, FieldDef, checkAnswers, cleanAnswers, cleanFields } from './field-schema';
import { CONTACT_FORM, LEGACY_FORMS, NEWSLETTER_FORM } from './legacy-templates';

describe('forms field-schema validation', () => {
  const fields: FieldDef[] = [
    { key: 'full_name', type: 'text', labelAr: 'الاسم', required: true, threeParts: true },
    { key: 'email', type: 'email', labelAr: 'البريد', required: true },
    { key: 'kind', type: 'select', labelAr: 'النوع', required: true, options: [{ value: 'person', ar: 'فرد' }, { value: 'company', ar: 'شركة' }] },
    { key: 'company_name', type: 'text', labelAr: 'الشركة', required: true, showIf: { key: 'kind', equals: 'company' } },
    { key: 'cv', type: 'file', labelAr: 'السيرة', fileKinds: ['pdf'] },
  ];

  it('accepts valid answers, strips unknown keys, and collects file fields separately', () => {
    const res = cleanAnswers(fields, {
      full_name: 'أحمد محمد علي',
      email: 'user@example.com',
      kind: 'person',
      company_name: 'ignored because hidden',
      extra_injected: 'should disappear',
    }, 'en');
    expect(res.answers).toEqual({
      full_name: 'أحمد محمد علي',
      email: 'user@example.com',
      kind: 'person',
    });
    expect(res.answers.extra_injected).toBeUndefined();
    expect(res.answers.company_name).toBeUndefined();
    expect(res.fileFields.map((f) => f.key)).toEqual(['cv']);
  });

  it('reports all validation errors together keyed by field key', () => {
    const res = checkAnswers(fields, { full_name: 'One Two', email: 'bad-email', kind: 'company' }, 'en');
    expect(Object.keys(res.errors).sort()).toEqual(['company_name', 'email', 'full_name']);
  });

  it('throws BadRequestException with structured fields payload on cleanAnswers failure', () => {
    try {
      cleanAnswers(fields, { full_name: 'A B C', email: 'not-an-email', kind: 'person' }, 'en');
      fail('expected cleanAnswers to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const body: any = (e as BadRequestException).getResponse();
      expect(body.fields).toHaveProperty('email');
    }
  });

  it('rejects reserved field keys in cleanFields', () => {
    expect(() => cleanFields([{ key: '__proto__', type: 'text', labelAr: 'x' }])).toThrow(BadRequestException);
    expect(() => cleanFields([{ key: 'consent', type: 'checkbox', labelAr: 'x' }])).toThrow(BadRequestException);
  });

  it('keeps all form templates (including newsletter-subscribe) valid for cleanFields', () => {
    expect(CONTEXT_TYPES).toContain('newsletter');
    for (const tpl of [...LEGACY_FORMS, CONTACT_FORM, NEWSLETTER_FORM]) {
      expect(() => cleanFields(tpl.fields)).not.toThrow();
    }
    const cleaned = cleanFields(NEWSLETTER_FORM.fields);
    expect(cleaned.map((f) => f.key)).toEqual(['email', 'phone', 'topics']);
  });
});
