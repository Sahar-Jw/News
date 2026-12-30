import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';
import { localize, localizeAny } from '../i18n/messages';
import { fieldLabel, type ValidationFail } from '../i18n/validation';
import { requestLang } from '../i18n/request-lang';
import { reportError } from '../utils/error-report';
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

/** What each HTTP status means for the visitor and what to do next (Arabic first; English for X-Lang: en). Used when the exception carries no readable message of its own. */
const STATUS_TEXT: Record<number, [string, string]> = {
  400: ['الطلب غير صالح، تحقق من البيانات المدخلة وأعد المحاولة', 'The request is not valid, check the data you entered and try again'],
  401: ['يلزم تسجيل الدخول للمتابعة، سجّل الدخول ثم أعد المحاولة', 'You need to sign in to continue, sign in and try again'],
  403: ['ليست لديك صلاحية لتنفيذ هذا الإجراء، تواصل مع مدير النظام إن كنت تحتاجه', 'You do not have permission to do this, contact the administrator if you need it'],
  404: ['العنصر أو الصفحة المطلوبة غير موجودة، ربما حُذفت أو تغيّر رابطها', 'The item or page you asked for does not exist, it may have been deleted or its link changed'],
  405: ['هذا الإجراء غير مسموح على هذا العنوان', 'This action is not allowed on this address'],
  408: ['استغرق الطلب وقتاً أطول من المسموح، تحقق من الاتصال وأعد المحاولة', 'The request took too long, check your connection and try again'],
  409: ['تعارض مع بيانات موجودة، راجع القيم المدخلة (قد تكون مكررة)', 'This conflicts with existing data, check the values you entered (they may be duplicated)'],
  413: ['حجم الملف أو الطلب أكبر من المسموح، صغّره وأعد المحاولة', 'The file or request is larger than allowed, make it smaller and try again'],
  415: ['نوع الملف غير مدعوم، استخدم صيغة مسموحة (مثل JPG أو PNG أو PDF)', 'This file type is not supported, use an allowed format (such as JPG, PNG or PDF)'],
  422: ['تعذّر معالجة البيانات المرسلة، راجع الحقول وأعد المحاولة', 'The data could not be processed, review the fields and try again'],
  429: ['أرسلت طلبات كثيرة خلال وقت قصير، انتظر دقيقة ثم أعد المحاولة', 'Too many requests in a short time, wait a minute and try again'],
  500: ['حدث خطأ غير متوقع في الخادم ولم يكتمل الطلب، حاول مرة أخرى بعد قليل، وإن تكرر الخطأ فأبلغ مدير النظام', 'An unexpected server error stopped the request, try again in a moment; if it keeps happening tell the administrator'],
  502: ['الخادم لا يستجيب حالياً، حاول بعد قليل', 'The server is not responding right now, try again shortly'],
  503: ['الخدمة غير متاحة مؤقتاً، حاول بعد قليل', 'The service is temporarily unavailable, try again shortly'],
  504: ['انتهت مهلة انتظار الخادم، حاول مرة أخرى', 'The server took too long to answer, try again'],
};
const ARABIC = /[\u0600-\u06FF]/;
const statusText = (status: number, lang: 'ar' | 'en'): string => (STATUS_TEXT[status] ?? STATUS_TEXT[status >= 500 ? 500 : 400])[lang === 'en' ? 1 : 0];
/** framework messages that mean a bad id / parameter in the address (ParseIntPipe & co.) */
const BAD_PARAM = /(numeric string|uuid|boolean string|enum) .*expected|^Validation failed \(/i;

/** PostgreSQL errors a person can act on: [HTTP status, error name, Arabic, English]. Everything else stays a generic 500 (and is logged). */
const PG_RULES: Record<string, [number, string, string, string]> = {
  '23503': [409, 'Conflict', 'لا يمكن إتمام العملية لأن هذا العنصر مرتبط بسجلات أخرى (احذف المرتبطات أولاً أو تأكد من أن العنصر المختار موجود)', 'This cannot be done because the item is linked to other records (remove the linked records first, or make sure the chosen item still exists)'],
  '23502': [400, 'Bad Request', 'هناك حقل مطلوب لم تتم تعبئته، راجع النموذج وأعد المحاولة', 'A required field was left empty, review the form and try again'],
  '23514': [400, 'Bad Request', 'إحدى القيم المدخلة غير مسموحة، راجع الحقول وأعد المحاولة', 'One of the values is not allowed, review the fields and try again'],
  '22001': [400, 'Bad Request', 'أحد النصوص المدخلة أطول من المسموح، اختصره وأعد المحاولة', 'One of the texts is longer than allowed, shorten it and try again'],
  '22003': [400, 'Bad Request', 'أحد الأرقام المدخلة خارج المجال المسموح، صحّحه وأعد المحاولة', 'One of the numbers is outside the allowed range, correct it and try again'],
  '22P02': [400, 'Bad Request', 'إحدى القيم المدخلة بصيغة غير صالحة، راجع الحقول وأعد المحاولة', 'One of the values has an invalid format, review the fields and try again'],
  // a NUL character (\u0000) in a search box, address or form answer: PostgreSQL cannot store or compare it
  '22021': [400, 'Bad Request', 'يحتوي النص المدخل على رموز غير صالحة، أعد كتابته وحاول من جديد', 'The text contains invalid characters, type it again and retry'],
  '22P05': [400, 'Bad Request', 'يحتوي النص المدخل على رموز غير صالحة، أعد كتابته وحاول من جديد', 'The text contains invalid characters, type it again and retry'],
  '22007': [400, 'Bad Request', 'التاريخ أو الوقت المدخل غير صالح، استخدم الصيغة YYYY-MM-DD', 'The date or time is not valid, use the format YYYY-MM-DD'],
  '22008': [400, 'Bad Request', 'التاريخ أو الوقت المدخل غير صالح، استخدم الصيغة YYYY-MM-DD', 'The date or time is not valid, use the format YYYY-MM-DD'],
  '40001': [409, 'Conflict', 'تعارضت هذه العملية مع عملية أخرى في اللحظة نفسها، أعد المحاولة', 'This conflicted with another operation at the same moment, please try again'],
  '40P01': [409, 'Conflict', 'تعارضت هذه العملية مع عملية أخرى في اللحظة نفسها، أعد المحاولة', 'This conflicted with another operation at the same moment, please try again'],
};

/** "Key (email)=(a@b.c) already exists." -> the visitor-facing name of the field ("email" -> البريد الإلكتروني), or null when it cannot be told. */
function duplicateField(e: any, lang: 'ar' | 'en'): string | null {
  const detail = String(e?.driverError?.detail ?? e?.detail ?? '');
  const col = /Key \(([^)=]+?)\)=/.exec(detail)?.[1]?.split(',')[0]?.trim().replace(/"/g, '');
  if (!col) return null;
  const camel = col.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
  const label = fieldLabel(camel, lang);
  return label === 'هذا الحقل' || label === camel.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()) ? null : label;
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
    const lang = requestLang(req);
    let own = false; // the message below was already written in the visitor's language: leave it as it is
    let fieldErrors: Record<string, string> | undefined; // { inputKey: message }: which input of a form each problem belongs to

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = STATUS_TEXT[500][0];
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse();
      if (typeof r === 'string') message = r;
      else {
        message = (r as any).message ?? exception.message;
        error = (r as any).error ?? error;
        const fe = (r as any).fields;
        if (fe && typeof fe === 'object' && !Array.isArray(fe)) {
          const pairs = Object.entries(fe).filter(([, v]) => typeof v === 'string' && v) as [string, string][];
          if (pairs.length) { fieldErrors = Object.fromEntries(pairs); own = true; }
        }
      }
    } else if (exception?.name === 'MulterError') {
      const tooBig = exception.code === 'LIMIT_FILE_SIZE';
      status = tooBig ? HttpStatus.PAYLOAD_TOO_LARGE : HttpStatus.BAD_REQUEST;
      message = uploadMessage(tooBig ? 'size' : /COUNT/.test(String(exception.code)) ? 'count' : /UNEXPECTED/.test(String(exception.code)) ? 'field' : 'other', lang);
      own = true;
      error = tooBig ? 'Payload Too Large' : 'Bad Request';
    } else if (exception instanceof QueryFailedError && (exception as any).code === '23505') {
      status = HttpStatus.CONFLICT;
      const field = duplicateField(exception, lang);
      message = field
        ? (lang === 'en' ? `"${field}" is already used by another record, enter a different value` : `«${field}» مستخدم مسبقاً في سجل آخر، أدخل قيمة مختلفة`)
        : (lang === 'en' ? 'This value already exists, enter a different one' : 'القيمة موجودة مسبقاً، أدخل قيمة مختلفة');
      own = true;
      error = 'Conflict';
    } else if (exception instanceof QueryFailedError && PG_RULES[String((exception as any).code ?? (exception as any).driverError?.code)]) {
      const [st, name, ar, en] = PG_RULES[String((exception as any).code ?? (exception as any).driverError?.code)];
      status = st;
      error = name;
      message = lang === 'en' ? en : ar;
      own = true;
      this.logger.warn(`${req.method} ${req.originalUrl} -> ${st} (database ${(exception as any).code ?? (exception as any).driverError?.code}): ${String((exception as any).driverError?.detail ?? exception.message).slice(0, 160)}`);
    } else if (exception?.type === 'entity.too.large') {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = lang === 'en' ? 'The data sent is too large. Shorten the texts or remove large pasted pictures, then try again' : 'حجم البيانات المرسلة كبير جداً. اختصر النصوص أو احذف الصور الكبيرة الملصقة ثم أعد المحاولة';
      own = true;
      error = 'Payload Too Large';
    } else if (isDatabaseDown(exception)) {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = lang === 'en' ? 'The service is temporarily unavailable (the database cannot be reached). Please try again in a moment.' : 'الخدمة غير متاحة مؤقتاً (تعذّر الاتصال بقاعدة البيانات). يرجى المحاولة بعد قليل.';
      own = true;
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
      reportError(`${req.method} ${req.originalUrl}`, exception);
    }

    const fails = exception instanceof HttpException ? ((exception as any).validationFails as ValidationFail[] | undefined) : undefined;
    const mc = status === 413 || status === 400 ? multerCode(message) : null;
    if (mc) message = uploadMessage(mc, lang);

    if (status === 429) message = statusText(429, 'ar');
    // framework / library messages are English only ("Forbidden resource", "Cannot GET /x", "Unexpected token } in JSON"): replace them with a sentence that says what happened and what to do
    const first = Array.isArray(message) ? String(message[0] ?? '') : String(message ?? '');
    if (!fails && !own && first && !ARABIC.test(first)) {
      message = BAD_PARAM.test(first) ? 'المعرّف أو القيمة في العنوان غير صالحة' : /JSON|entity\.parse/i.test(first) || exception?.type === 'entity.parse.failed' ? 'تعذّرت قراءة البيانات المرسلة، أعد تحميل الصفحة وحاول من جديد' : statusText(status, 'ar');
    }

    // every message above is written in Arabic; English clients (X-Lang: en) get the English text
    if (fieldErrors) {
      fieldErrors = Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [k, localize(v, lang)]));
      message = Object.values(fieldErrors);
    } else if (fails?.length) {
      const texts = fails.map((f) => (lang === 'en' ? f.en ?? localize(f.ar, 'en') : f.ar));
      message = texts;
      // the same sentences by input name (first problem of each), so a form can show each one under its own input
      const byProp: Record<string, string> = {};
      fails.forEach((f, i) => { if (f.prop && !byProp[f.prop]) byProp[f.prop] = texts[i]; });
      if (Object.keys(byProp).length) fieldErrors = byProp;
    }
    else if (lang === 'en' && message === statusText(status, 'ar')) message = statusText(status, 'en');
    else if (!own) message = localizeAny(message, lang);

    res.status(status).json({ statusCode: status, error, message, ...(fieldErrors ? { fields: fieldErrors } : {}), timestamp: new Date().toISOString() });
  }
}
