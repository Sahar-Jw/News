import { trainerNameKey } from './trainer-name';

describe('trainerNameKey', () => {
  it('ignores spaces, case and Arabic spelling variants', () => {
    expect(trainerNameKey('  أحمد   علي ')).toBe(trainerNameKey('احمد علي'));
    expect(trainerNameKey('فاطمة مُنى')).toBe(trainerNameKey('فاطمه مني'));
    expect(trainerNameKey('John  SMITH')).toBe(trainerNameKey('john smith'));
  });
  it('keeps different names apart', () => {
    expect(trainerNameKey('أحمد علي')).not.toBe(trainerNameKey('أحمد عليان'));
  });
});
