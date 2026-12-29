// Both languages together: for server code and tests only. Browser code gets one language through lib/i18n.tsx.
import ar from './dict/ar';
import en from './dict/en';

export const DICT: Record<string, Record<string, string>> = { ar, en };
