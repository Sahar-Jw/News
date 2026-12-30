import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

const ARABIC = /[\u0600-\u06FF]/;
function run(exception: unknown, lang: 'ar' | 'en') {
  let body: any;
  const res = { status: () => ({ json: (b: unknown) => { body = b; } }), setHeader: () => undefined };
  const req = { headers: { 'x-lang': lang }, query: {}, method: 'POST', originalUrl: '/x' };
  new AllExceptionsFilter().catch(exception, { switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }) } as any);
  return body;
}

describe('AllExceptionsFilter', () => {
  it('answers validation failures per input, in the language of the request', () => {
    const e = new BadRequestException(['x']);
    (e as any).validationFails = [{ prop: 'email', ar: 'البريد غير صالح', en: 'The e-mail is not valid' }];
    expect(run(e, 'en').fields).toEqual({ email: 'The e-mail is not valid' });
    expect(run(e, 'ar').fields).toEqual({ email: 'البريد غير صالح' });
  });
  it('never answers an English request with Arabic (upload and size errors)', () => {
    for (const e of [{ name: 'MulterError', code: 'LIMIT_FILE_COUNT' }, { type: 'entity.too.large' }, { code: 'ECONNREFUSED' }, new PayloadTooLargeException('File too large')]) {
      expect(String(run(e, 'en').message)).not.toMatch(ARABIC);
      expect(String(run(e, 'ar').message)).toMatch(ARABIC);
    }
  });
});
