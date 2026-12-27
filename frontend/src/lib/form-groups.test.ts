import { describe, expect, it } from 'vitest';
import { formGroupKey } from './form-groups';

describe('form groups', () => {
  it('puts each form under its page', () => {
    expect(['contact', 'contact-one-stop', 'contact-women', 'membership', 'women-membership', 'trainer-application', 'expo-info', 'my-form'].map(formGroupKey))
      .toEqual(['contact', 'onestop', 'women', 'membership', 'women', 'training', 'expo', 'other']);
  });
});
