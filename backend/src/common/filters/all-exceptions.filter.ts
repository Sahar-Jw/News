import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { localizeAny } from '../i18n/messages';
import { requestLang } from '../i18n/request-lang';
import { uploadLimits } from '../upload-limits';

const DB_DOWN_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENOTFOUND', 'EPIPE', '57P01', '57P02', '57P03', '57014', '53300', '08000', '08001', '08003', '08004', '08006']);
const DB_DOWN_TEXT = /not yet accepting connections|database system is (starting up|shutting down|in recovery)|connection terminated|terminating connection|connection refused|timeout exceeded when trying to connect|server closed the connection|too many clients/i;

/** the database cannot be reached (down, restarting, in crash recovery, out of connections): a temporary 503, not a bug of the API */
export function isDatabaseDown(e: any): boolean {
  if (!e) return false;
  const list = [e, e.driverError, ...(Array.isArray(e.errors) ? e.errors : [])];
  return list.some((x) => x && (DB_DOWN_CODES.has(String(x.code)) || DB_DOWN_TEXT.test(String(x.message ?? ''))));
}


/** The text of an upload refused by the multipart parser (multer / Nest answer in English: "File too large"), in the language of the request and with the limits in force. */
function uploadMessage(code: 'size' | 'count' | 'field' | 'other', lang: 'ar' | 'en'): string {
  const img = uploadLimits.imageMb;
  const pdf = uploadLimits.pdfMb;
  if (code === 'size') return lang === 'en' ? `The file exceeds the allowed size (pictures up to ${img} MB, PDF up to ${pdf} MB)` : `حجم الملف يتجاوز الحد المسموح (الصور حتى ${img} ميغابايت، وملفات PDF حتى ${pdf} ميغابايت)`;
  if (code === 'count') return lang === 'en' ? 'The number of files exceeds the allowed limit' : 'عدد الملفات يتجاوز الحد المسموح';
  if (code === 'field') return lang === 'en' ? 'Unexpected file field' : 'حقل الملف غير متوقع';
  return lang === 'en' ? 'The uploaded file is invalid' : 'الملف المرفوع غير صالح';
}

/** Nest turns multer errors into HttpExceptions that carry multer's English text: recognise them by that text. */
function multerCode(message: unknown): 'size' | 'count' | 'field' | 'other' | null {
  const m = Array.isArray(message) ? message[0] : message;
  if (typeof m !== 'string') return null;
  if (/^File too large$/i.test(m)) return 'size';
  if (/^Too many (files|parts)$/i.test(m)) return 'count';
  if (/^Unexpected field/i.test(m)) return 'field';
  if (/^(Multipart:|Field (value|name) too long|Too many fields|Malformed part header|Unexpected end of form)/i.test(m)) return 'other';
  return null;
}

/** Unified error body; never leaks internals or filesystem paths (SRS 21). */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');
  // while the database is down every request fails the same way: one short line every 30 s says so, instead of a stack trace per request
  private dbDownSince = 0;
  private dbDownCount = 0;

  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'حدث خطأ غير متوقع';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      if (typeof r === 'string') message = r;
      else {
        message = (r as any).message ?? exception.message;
        error = (r as any).error ?? error;
      }
    } else if (exception?.name === 'MulterError') {
      const tooBig = exception.code === 'LIMIT_FILE_SIZE';
      status = tooBig ? HttpStatus.PAYLOAD_TOO_LARGE : HttpStatus.BAD_REQUEST;
      message = tooBig ? 'حجم الملف يتجاوز الحد المسموح' : 'ملف مرفوع غير صالح أو عدد الملفات يتجاوز الحد';
      error = tooBig ? 'Payload Too Large' : 'Bad Request';
    } else if (exception instanceof QueryFailedError && (exception as any).code === '23505') {
      status = HttpStatus.CONFLICT;
      message = 'القيمة موجودة مسبقاً';
      error = 'Conflict';
    } else if (exception?.type === 'entity.too.large') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = 'حجم الطلب كبير جداً';
      error = 'Payload Too Large';
    } else if (isDatabaseDown(exception)) {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = 'الخدمة غير متاحة مؤقتاً (تعذّر الاتصال بقاعدة البيانات). يرجى المحاولة بعد قليل.';
      error = 'Service Unavailable';
      res.setHeader('Retry-After', '15');
      this.dbDownCount++;
      if (Date.now() - this.dbDownSince > 30_000) {
        this.logger.warn(`Database unreachable (${exception?.code ?? exception?.errors?.[0]?.code ?? 'connection error'}: ${String(exception?.message ?? '').slice(0, 120)}) - answering 503; ${this.dbDownCount} request(s) refused so far`);
        this.dbDownSince = Date.now();
        this.dbDownCount = 0;
      }
    } else {
      this.logger.error(`${req.method} ${req.originalUrl}`, exception?.stack ?? String(exception));
    }

    const lang = requestLang(req);
    const mc = status === 413 || status === 400 ? multerCode(message) : null;
    if (mc) message = uploadMessage(mc, lang);
    else if (exception?.name === 'MulterError' && status === 413) message = uploadMessage('size', lang);

    if (status === 429) message = 'تم تجاوز عدد المحاولات المسموح، حاول لاحقاً';

    // every message above is written in Arabic; English clients (X-Lang: en) get the English text
    message = localizeAny(message, lang);

    res.status(status).json({ statusCode: status, error, message, timestamp: new Date().toISOString() });
  }
}
