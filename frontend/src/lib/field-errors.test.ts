import { describe, expect, it } from 'vitest';
import { errorForLabel } from './field-errors';

describe('errorForLabel', () => {
  const errors = { nameAr: 'الحقل «الاسم (بالعربية)» مطلوب', email: '"E-mail" is not a valid e-mail address' };
  it('puts a sentence under the input whose label it quotes', () => {
    expect(errorForLabel(errors, 'الاسم بالعربية')).toBe(errors.nameAr);
    expect(errorForLabel(errors, 'E-mail *')).toBe(errors.email);
  });
  it('leaves other inputs alone', () => expect(errorForLabel(errors, 'العنوان')).toBeUndefined());
});
