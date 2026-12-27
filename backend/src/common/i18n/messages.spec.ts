import { localize } from './messages';

const ARABIC = /[\u0600-\u06FF]/;

describe('localize', () => {
  it('translates audit descriptions, keeping names and numbers', () => {
    expect(localize('إضافة لجنة: Tourism', 'en')).toBe('Committee added: Tourism');
    expect(localize('تصدير 12 سجل (csv)', 'en')).toBe('Exported 12 record(s) (csv)');
    expect(localize('تعديل القائمة الرئيسية (3 قائمة، 14 رابط)', 'en')).toBe('Main menu updated (3 menu(s), 14 link(s))');
    expect(localize('تعطيل المستخدم a@b.com', 'en')).toBe('User deactivated: a@b.com');
    expect(localize('حذف 2 طلباً تجاوز مدة الاحتفاظ (90 يوماً) في membership', 'en')).not.toMatch(ARABIC);
  });
  it('translates form and phone errors', () => {
    expect(localize('الحقل رقم 2 غير صالح', 'en')).toBe('Field number 2 is invalid');
    expect(localize('رقم الواتساب قصير، تأكد أنك كتبت الرقم كاملاً', 'en')).not.toMatch(ARABIC);
    expect(localize('الحقول التالية مطلوبة: company، phone', 'en')).toBe('The following fields are required: company, phone');
  });
  it('leaves Arabic requests unchanged', () => {
    expect(localize('إضافة لجنة: Tourism', 'ar')).toBe('إضافة لجنة: Tourism');
  });
});
