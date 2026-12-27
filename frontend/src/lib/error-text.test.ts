import { describe, expect, it } from 'vitest';
import { friendlyError } from './error-text';

describe('friendlyError', () => {
  it('keeps the server’s own messages that mention PDF, JSON or time', () => {
    for (const m of ['The PDF file exceeds 10 MB', 'The request took too long, check your connection and try again', 'Choose a PDF, DOC or DOCX file']) {
      expect(friendlyError(m, 'en')).toBe(m);
    }
  });
  it('explains browser and library errors in the page language', () => {
    expect(friendlyError('Failed to fetch', 'en')).toContain('Could not reach the server');
    expect(friendlyError('Invalid PDF structure.', 'en')).toContain('could not be opened');
    expect(friendlyError('Unexpected token < in JSON at position 0', 'en')).toContain('could not read');
    expect(friendlyError('Failed to fetch', 'ar')).toMatch(/[\u0600-\u06FF]/);
  });
});
