import type { Lang } from './utils';

const ARABIC = /[\u0600-\u06FF]/;

/** Browser / library error texts (always English) and what they mean for the visitor. */
const KNOWN: [RegExp, string, string][] = [
  [/failed to fetch|load failed|networkerror|network request failed|^network error|^timeout\b|operation was aborted|signal is aborted|blocked by cors/i, 'تعذّر الاتصال بالخادم، تحقق من اتصال الإنترنت ثم أعد المحاولة', 'Could not reach the server, check your internet connection and try again'],
  [/could not (read|prepare) image/i, 'تعذّرت معالجة الصورة، جرّب صورة أخرى بصيغة JPG أو PNG أو WebP', 'The picture could not be processed, try another JPG, PNG or WebP picture'],
  [/invalid pdf|not a pdf|pdf structure|InvalidPDF|MissingPDF/i, 'تعذّر فتح ملف PDF، تأكد أن الملف سليم ثم أعد المحاولة', 'The PDF file could not be opened, make sure it is not damaged and try again'],
  [/popup blocked/i, 'منع المتصفح فتح النافذة، اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة', 'The browser blocked the window, allow pop-ups for this site and try again'],
  [/only pictures/i, 'يمكن إضافة الصور فقط في هذا الحقل', 'Only pictures can be added here'],
  [/unexpected token|unexpected end of json|not valid json|syntaxerror/i, 'وصلت من الخادم إجابة غير مفهومة، أعد تحميل الصفحة وحاول من جديد', 'The server sent an answer we could not read, reload the page and try again'],
  [/^http \d+|status code/i, 'رفض الخادم الطلب، أعد المحاولة بعد قليل', 'The server refused the request, try again shortly'],
];

/**
 * Error text to show a person. A message already written in Arabic (the API answers in the page language) is kept;
 * the English text of a browser / library error is replaced by a sentence that says what happened and what to do.
 * On an English page an English text is kept (unless it is a known technical one).
 */
export function friendlyError(message: unknown, lang: Lang): string {
  const m = typeof message === 'string' ? message : message instanceof Error ? message.message : String(message ?? '');
  const ar = lang === 'ar';
  if (!m.trim()) return ar ? 'حدث خطأ غير متوقع، حاول مرة أخرى' : 'An unexpected error occurred, please try again';
  if (ar && ARABIC.test(m)) return m;
  for (const [re, a, e] of KNOWN) if (re.test(m)) return ar ? a : e;
  if (!ar) return m;
  return 'حدث خطأ غير متوقع، حاول مرة أخرى وإن تكرر فأبلغ مدير النظام';
}
