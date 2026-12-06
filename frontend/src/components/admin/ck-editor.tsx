'use client';
import { useEffect, useMemo, useRef } from 'react';
import { CKEditor } from '@ckeditor/ckeditor5-react';
import {
  Alignment, AutoImage, AutoLink, Autoformat, BlockQuote, Bold, ClassicEditor, Essentials, FontBackgroundColor, FontColor, FontSize, Heading, HorizontalLine,
  Image, ImageCaption, ImageInsert, ImageResize, ImageStyle, ImageTextAlternative, ImageToolbar, ImageUpload, Indent, IndentBlock, Italic, Link, LinkImage, List,
  Paragraph, PasteFromOffice, RemoveFormat, SourceEditing, Strikethrough, Subscript, Superscript, Table, TableCellProperties, TableColumnResize, TableProperties,
  TableToolbar, Underline,
} from 'ckeditor5';
import arTranslations from 'ckeditor5/translations/ar.js';
import 'ckeditor5/ckeditor5.css';
import { api, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

/**
 * Uploads a picture the moment it is dropped / pasted / chosen (POST /admin/editor-images, same checks and compression as every other picture)
 * and puts its address in the text. The address is stored whole (https://<api>/files/news/x.jpg) because the public pages may be on another domain than the API.
 */
function UploadAdapterPlugin(editor: any) {
  editor.plugins.get('FileRepository').createUploadAdapter = (loader: any) => ({
    upload: async () => {
      const file: File = await loader.file;
      const form = new FormData();
      form.set('upload', file);
      try {
        const r = await api<{ url: string }>('/admin/editor-images', { method: 'POST', form });
        return { default: fileUrl(r.url) };
      } catch (e: any) {
        throw e?.message || 'Upload failed'; // CKEditor shows this text in its own notification
      }
    },
    abort: () => undefined,
  });
}

/** One toolbar for everything the editor can do; "|" = a divider. Wraps on small screens instead of hiding buttons. */
const TOOLBAR = [
  'undo', 'redo', '|', 'heading', '|', 'bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript', 'removeFormat', '|',
  'fontSize', 'fontColor', 'fontBackgroundColor', '|', 'alignment', '|', 'bulletedList', 'numberedList', 'outdent', 'indent', '|',
  'link', 'insertImage', 'insertTable', 'blockQuote', 'horizontalLine', '|', 'sourceEditing',
];

/**
 * The rich text editor (CKEditor 5): headings, text styles, colours, sizes, alignment, lists, links, tables and PICTURES - upload by button, drag & drop or paste;
 * click a picture to choose where it sits (in the line, text wrapping left / right, or on its own line left / centre / right), its size, a caption and a link.
 * The value is HTML; the server cleans it again on save (see sanitizeRichText).
 */
export default function CkEditor({ value, onChange, dir, placeholder }: { value: string; onChange: (html: string) => void; dir: 'rtl' | 'ltr'; placeholder?: string }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const editorRef = useRef<ClassicEditor | null>(null);
  const last = useRef(value); // the text the editor holds: it starts as the given value, then is the last text the editor itself reported: a different `value` came from outside (another record was loaded)

  useEffect(() => {
    if (editorRef.current && value !== last.current) { last.current = value; editorRef.current.setData(value || ''); }
  }, [value]);

  const config = useMemo(() => ({
    licenseKey: 'GPL',
    plugins: [
      Essentials, Autoformat, Paragraph, Heading, Bold, Italic, Underline, Strikethrough, Subscript, Superscript, RemoveFormat, FontSize, FontColor, FontBackgroundColor,
      Alignment, List, Indent, IndentBlock, Link, AutoLink, BlockQuote, HorizontalLine, PasteFromOffice, SourceEditing,
      Image, ImageToolbar, ImageCaption, ImageStyle, ImageResize, ImageTextAlternative, ImageUpload, ImageInsert, LinkImage, AutoImage,
      Table, TableToolbar, TableProperties, TableCellProperties, TableColumnResize,
    ],
    extraPlugins: [UploadAdapterPlugin as any],
    language: { ui: ar ? 'ar' : 'en', content: dir === 'rtl' ? 'ar' : 'en' },
    translations: ar ? [arTranslations] : undefined,
    placeholder,
    toolbar: { items: TOOLBAR, shouldNotGroupWhenFull: true },
    heading: {
      options: [
        { model: 'paragraph' as const, title: ar ? 'فقرة' : 'Paragraph', class: 'ck-heading_paragraph' },
        { model: 'heading2' as const, view: 'h2', title: ar ? 'عنوان 2' : 'Heading 2', class: 'ck-heading_heading2' },
        { model: 'heading3' as const, view: 'h3', title: ar ? 'عنوان 3' : 'Heading 3', class: 'ck-heading_heading3' },
        { model: 'heading4' as const, view: 'h4', title: ar ? 'عنوان 4' : 'Heading 4', class: 'ck-heading_heading4' },
      ],
    },
    // class based sizes (text-small / text-big ...): the public pages style them in globals.css
    fontSize: { options: ['tiny', 'small', 'default', 'big', 'huge'] as any, supportAllValues: false },
    fontColor: { colorPicker: { format: 'hex' as const } },
    fontBackgroundColor: { colorPicker: { format: 'hex' as const } },
    link: {
      defaultProtocol: 'https://',
      decorators: { openInNewTab: { mode: 'manual' as const, label: ar ? 'فتح في تبويب جديد' : 'Open in a new tab', attributes: { target: '_blank', rel: 'noopener noreferrer' } } },
    },
    image: {
      // placing: in the line / text wrapping (left, right) / on its own line (left, centre, right); size in % of the text width so it stays responsive
      toolbar: ['imageStyle:inline', 'imageStyle:wrapText', 'imageStyle:breakText', '|', 'resizeImage', '|', 'toggleImageCaption', 'imageTextAlternative', 'linkImage'],
      resizeUnit: '%' as const,
      resizeOptions: [
        { name: 'resizeImage:original', value: null, label: ar ? 'الحجم الأصلي' : 'Original size' },
        { name: 'resizeImage:25', value: '25', label: '25%' },
        { name: 'resizeImage:50', value: '50', label: '50%' },
        { name: 'resizeImage:75', value: '75', label: '75%' },
      ],
      insert: { type: 'auto' as const, integrations: ['upload', 'url'] as ('upload' | 'url')[] },
    },
    table: { contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells', 'tableProperties', 'tableCellProperties'] },
  }), [ar, dir, placeholder]);

  // the editor is built once per direction / language: a change of either rebuilds it with the current text
  return (
    <div className="news-ck" dir={dir === 'rtl' ? 'rtl' : 'ltr'}>
      <CKEditor
        key={`${dir}-${ar ? 'ar' : 'en'}`}
        editor={ClassicEditor}
        config={config as any}
        data={last.current || ''}
        onReady={(editor) => { editorRef.current = editor; }}
        onChange={(_, editor) => { const html = editor.getData(); last.current = html; onChange(html); }}
      />
    </div>
  );
}
