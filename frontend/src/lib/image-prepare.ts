import { tr } from './lang';
import { UL } from './upload-limits';

const MAX_EDGE = 2560;
const SCALE = 0.8;
const MAX_PASSES = 8;
const JPEG_QUALITIES = [0.82, 0.68, 0.54, 0.4];
const PREPARABLE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error(tr(`تعذّرت قراءة الصورة «${file.name}»، جرّب صورة أخرى بصيغة JPG أو PNG أو WebP`, `Could not read the picture "${file.name}", try another JPG, PNG or WebP picture`))); };
    image.src = url;
  });
}

function encode(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error(tr('تعذّر تجهيز الصورة للرفع، جرّب صورة أخرى', 'Could not prepare the picture for upload, try another one'))),
      type,
      quality,
    );
  });
}

async function shrinkImage(file: File): Promise<File> {
  if (!PREPARABLE_TYPES.has(file.type) || file.size <= UL.imageBytes) return file;

  const image = await loadImage(file);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error(tr('تعذّر تجهيز الصورة للرفع، جرّب صورة أخرى', 'Could not prepare the picture for upload, try another one'));

  let scale = Math.min(1, MAX_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  let smallest: Blob | undefined;

  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const qualities = file.type === 'image/png' ? [undefined] : JPEG_QUALITIES;
    for (const quality of qualities) {
      const blob = await encode(canvas, file.type, quality);
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= UL.imageBytes) {
        return new File([blob], file.name, { type: blob.type, lastModified: file.lastModified });
      }
    }

    scale *= SCALE;
  }

  if (smallest && smallest.size < file.size) {
    return new File([smallest], file.name, { type: smallest.type, lastModified: file.lastModified });
  }
  return file;
}

/** Re-encodes oversized still images before upload; other form fields and animated images are left unchanged. */
export async function shrinkFormImages(form: FormData): Promise<FormData> {
  if (typeof document === 'undefined') return form;

  const prepared = new FormData();
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') prepared.append(key, value);
    else prepared.append(key, await shrinkImage(value), value.name);
  }
  return prepared;
}
