import { BadGatewayException, BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { uploadLimits } from '../../common/upload-limits';
import { ConfigService } from '@nestjs/config';
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { createReadStream, promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { MAX_DOC_BYTES, MAX_IMAGE_BYTES, MAX_PDF_BYTES } from '../../common/constants';

type Detected = { mime: string; ext: string };

/** A file streamed out of the S3 bucket (see FileStorageService.openS3). */
export interface S3File {
  notModified: boolean; // true = the browser's cached copy is still current (no body)
  body: Readable | null;
  contentType: string;
  contentLength?: number;
  etag?: string;
  lastModified?: Date;
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon',
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const mimeFor = (name: string) => MIME_BY_EXT[path.extname(name).slice(1).toLowerCase()] || 'application/octet-stream';
const SAFE_KEY = /^[A-Za-z0-9_\-./]+$/; // same rule resolveSafe() applies to every served path
const SEED_MARKER = '.seeded';
/** Files are named with a random UUID and never rewritten, so a public copy can be cached by the browser for good. Fixed names (seed files) keep a short cache. */
const UUID_NAME = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]+$/i;
export const publicCacheControl = (rel: string) => (UUID_NAME.test(rel) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400');
/** Every picture a user uploads is fitted inside a box of this many pixels (width and height; the shape is kept, a smaller picture is never enlarged). */
export const IMAGE_BOX = 800;
/** Wide pictures that are meant to fill the page (home hero slides, EXPO hero / banner, ads): only the width is limited, they are NOT shrunk to the box. */
export const HERO_WIDTH = 1920;
/** Scans of papers sent through application forms (membership, trainers, dynamic forms) stay readable: a bigger box than normal pictures. */
export const ATTACHMENT_BOX = 1600;
/** A picture that is already inside the box but heavier than this is saved again (smaller) when that really saves bytes. */
const REENCODE_ABOVE_BYTES = 300 * 1024;
/** The widths a picture may be asked for (?w=): a short list keeps the cache of resized copies small. */
export const VARIANT_WIDTHS = [160, 320, 480, 640, 960, 1280, 1920];

let sharp: any = null;
try {
  // optional dependency – the app works without it (images stored as uploaded)
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  sharp = require('sharp');
  // the site stores a lot of images: keep the image library's memory and CPU use small so a burst of uploads cannot starve the server
  sharp.cache({ memory: 64, files: 0, items: 32 });
  sharp.concurrency(2);
} catch {
  sharp = null;
}

/** a storage answer that means "too many requests / try again in a moment" (SlowDown, 503, 429 ...) */
export const isS3Busy = (e: any) => {
  const st = e?.$metadata?.httpStatusCode;
  return st === 503 || st === 429 || st === 500 || st === 502 || st === 504 || ['SlowDown', 'ServiceUnavailable', 'ThrottlingException', 'RequestLimitExceeded', 'RequestTimeout', 'TimeoutError', 'InternalError'].includes(e?.name) || ['ECONNRESET', 'ETIMEDOUT', 'EPIPE'].includes(e?.code);
};
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export const PUBLIC_FOLDERS = ['news', 'users', 'site', 'team', 'documents', 'occasions', 'gallery', 'ads'] as const;
export const PRIVATE_PREFIX = 'private/';

@Injectable()
export class FileStorageService implements OnModuleInit {
  private readonly logger = new Logger(FileStorageService.name);
  readonly root: string;
  /** 'local' = files on disk / a mounted volume (STORAGE_DIR). 's3' = S3-compatible bucket (S3_* variables). */
  readonly driver: 'local' | 's3';
  private readonly s3: S3Client | null = null;
  private s3Cfg: any = null;
  /** same bucket, but the SDK never retries by itself: used for streamed uploads, where backupPut() does the retrying with a fresh stream each time */
  private s3Once: S3Client | null = null;
  private readonly bucket: string = '';
  /** optional folder inside the bucket (S3_PREFIX=storage -> objects live at "storage/users/x.jpg"); DB paths never contain it */
  private readonly prefix: string = '';
  private cfgInfo = '';
  private readonly seedDir: string;
  private readonly seedEnabled: boolean;
  /** quality of a picture that had to be scaled down (JPEG / WebP); IMAGE_QUALITY=60..100, default 82 = looks the same, far fewer bytes */
  private readonly imageQuality: number;

  constructor(private readonly config: ConfigService) {
    this.root = path.resolve(config.get<string>('STORAGE_DIR') || './storage');
    this.seedDir = path.resolve(config.get<string>('SEED_DIR') || './storage-seed');
    this.seedEnabled = config.get<string>('S3_SEED') !== 'false';
    this.imageQuality = Math.min(100, Math.max(60, Number(config.get<string>('IMAGE_QUALITY')) || 82));

    // first non-empty variable wins; the AWS_* names are what S3 providers hand out in their ".env" snippet
    const used: Record<string, string> = {}; // which variable each value came from (shown in the startup log)
    const pick = (...names: string[]) => {
      for (const n of names) {
        // trims spaces and surrounding quotes (a value pasted as "abc" or 'abc' into a hosting panel keeps the quotes)
        const v = (config.get<string>(n) || '').trim().replace(/^(["'])(.*)\1$/, '$2').trim();
        if (v) {
          used[names[0]] = n;
          return v;
        }
      }
      return '';
    };
    const mask = (v: string) => (v.length > 10 ? `${v.slice(0, 4)}…${v.slice(-4)}` : v ? '****' : '(empty)');
    const bucket = pick('S3_BUCKET', 'AWS_S3_BUCKET', 'AWS_BUCKET');
    const wanted = (config.get<string>('STORAGE_DRIVER') || (bucket ? 's3' : 'local')).trim().toLowerCase();
    this.driver = wanted === 's3' ? 's3' : 'local';
    if (this.driver === 's3') {
      const accessKeyId = pick('S3_ACCESS_KEY_ID', 'S3_ACCESS_KEY', 'AWS_ACCESS_KEY_ID');
      const secretAccessKey = pick('S3_SECRET_ACCESS_KEY', 'S3_SECRET_KEY', 'AWS_SECRET_ACCESS_KEY');
      if (!bucket || !accessKeyId || !secretAccessKey) {
        throw new Error(
          `S3 storage is missing: ${[!bucket && 'S3_BUCKET', !accessKeyId && 'S3_ACCESS_KEY_ID (or AWS_ACCESS_KEY_ID)', !secretAccessKey && 'S3_SECRET_ACCESS_KEY (or AWS_SECRET_ACCESS_KEY)'].filter(Boolean).join(', ')}`,
        );
      }
      let endpoint = pick('S3_ENDPOINT', 'AWS_ENDPOINT_URL_S3', 'AWS_ENDPOINT_URL', 'AWS_ENDPOINT');
      if (endpoint && !/^https?:\/\//i.test(endpoint)) endpoint = `https://${endpoint}`;
      this.bucket = bucket;
      this.cfgInfo = `bucket=${bucket} endpoint=${endpoint || '(AWS default)'} region=${pick('S3_REGION', 'AWS_REGION', 'AWS_DEFAULT_REGION') || 'us-east-1'} keyId=${mask(accessKeyId)} (${accessKeyId.length} chars, from ${used['S3_ACCESS_KEY_ID'] ?? '?'}) secret=${secretAccessKey.length} chars (from ${used['S3_SECRET_ACCESS_KEY'] ?? '?'})`;
      const pre = pick('S3_PREFIX', 'S3_KEY_PREFIX').replace(/^\/+|\/+$/g, '');
      this.prefix = pre ? `${pre}/` : '';
      this.s3Cfg = {
        region: pick('S3_REGION', 'AWS_REGION', 'AWS_DEFAULT_REGION') || 'us-east-1',
        endpoint: endpoint || undefined,
        forcePathStyle: config.get<string>('S3_FORCE_PATH_STYLE') !== 'false', // most S3-compatible providers need path-style
        credentials: { accessKeyId, secretAccessKey },
        // newer SDKs add CRC32 checksums to every request, which many S3-compatible providers reject
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      };
      // the provider answers "SlowDown" (HTTP 503) when it gets too many requests: retry a few times with growing pauses (S3_MAX_ATTEMPTS, default 5)
      this.s3 = new S3Client({ ...this.s3Cfg, maxAttempts: Math.max(1, Number(config.get<string>('S3_MAX_ATTEMPTS')) || 5), retryMode: 'standard' });
    }
  }

  async onModuleInit() {
    if (this.driver === 's3') await this.initS3();
    else for (const f of [...PUBLIC_FOLDERS, 'private/cv', 'tmp']) await fs.mkdir(path.join(this.root, f), { recursive: true });
    if (!sharp) this.logger.warn('"sharp" is not installed: images will be validated but NOT resized/compressed.');
  }

  // ---------- S3 ----------
  private errText(e: any) {
    return `${e?.name ?? 'Error'}${e?.$metadata?.httpStatusCode ? ` (HTTP ${e.$metadata.httpStatusCode})` : ''}: ${e?.message ?? e}`;
  }

  /** relative storage path -> object key inside the bucket */
  private key(rel: string) {
    return this.prefix + rel;
  }

  private async initS3() {
    this.logger.log(`S3 config: ${this.cfgInfo} prefix="${this.prefix}"`);
    try {
      await this.s3!.send(new HeadBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`S3 storage ready: bucket "${this.bucket}"`);
    } catch (e) {
      // not fatal: the API still starts, and the seed below / every upload will show the precise error
      this.logger.error(`S3 bucket "${this.bucket}" check failed - ${this.errText(e)}`);
    }
    await this.s3Diagnostics();
    if (this.seedEnabled) await this.seedBucket();
  }

  /** Logs what the app can see / do in the bucket, so "files missing" and "upload fails" are explained in the log. */
  private async s3Diagnostics() {
    try {
      const l = await this.s3!.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: this.prefix, MaxKeys: 5 }));
      const n = l.KeyCount ?? l.Contents?.length ?? 0;
      this.logger.log(
        n
          ? `S3 listing OK: found objects under prefix \"${this.prefix}\" (e.g. ${(l.Contents ?? []).slice(0, 3).map((o) => o.Key).join(', ')})`
          : `S3 listing: NO objects under prefix \"${this.prefix}\". If your files sit in a folder of the bucket (e.g. \"storage/\"), set S3_PREFIX=storage`,
      );
    } catch (e) {
      this.logger.error(`S3 listing failed - ${this.errText(e)}`);
    }
    const probe = `${this.prefix}.healthcheck`;
    try {
      await this.s3!.send(new PutObjectCommand({ Bucket: this.bucket, Key: probe, Body: new Date().toISOString(), ContentType: 'text/plain' }));
      await this.s3!.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: probe }));
      this.logger.log('S3 write test OK (the access key can upload and delete)');
    } catch (e) {
      this.logger.error(`S3 WRITE TEST FAILED - uploads will fail: ${this.errText(e)}`);
    }
  }

  private async listSeedFiles(dir: string, prefix = ''): Promise<string[]> {
    const out: string[] = [];
    for (const d of await fs.readdir(dir, { withFileTypes: true })) {
      if (d.name.startsWith('.')) continue; // .gitkeep etc.
      const rel = prefix ? `${prefix}/${d.name}` : d.name;
      if (d.isDirectory()) out.push(...(await this.listSeedFiles(path.join(dir, d.name), rel)));
      else if (d.isFile()) out.push(rel);
    }
    return out;
  }

  /**
   * Uploads the files shipped with the app (storage-seed/, the images committed in the repo) into the bucket ONCE,
   * so a new bucket is not empty. A ".seeded" marker object is written only after every file arrived; after that
   * nothing is copied again, so images deleted later from the admin panel never come back.
   */
  private async seedBucket() {
    try {
      if (this.config.get<string>('S3_SEED_FORCE') === 'true') throw new Error('forced');
      await this.s3!.send(new HeadObjectCommand({ Bucket: this.bucket, Key: this.key(SEED_MARKER) }));
      this.logger.log('S3 bucket already seeded - skipping');
      return;
    } catch {
      /* marker missing (or not readable) -> seed */
    }
    let files: string[];
    try {
      files = await this.listSeedFiles(this.seedDir);
    } catch {
      this.logger.log(`S3 seed folder not found (${this.seedDir}) - nothing to upload`);
      return;
    }
    const keys = files.filter((k) => SAFE_KEY.test(k) && !k.split('/').some((seg) => seg === '..' || seg === ''));
    const skipped = files.length - keys.length;
    this.logger.log(`S3 seeding: uploading ${keys.length} files from ${this.seedDir}${skipped ? ` (${skipped} skipped: unsupported file names)` : ''}`);
    let done = 0;
    let failed = 0;
    const BATCH = 8;
    for (let i = 0; i < keys.length; i += BATCH) {
      await Promise.all(
        keys.slice(i, i + BATCH).map(async (key) => {
          try {
            await this.s3!.send(
              new PutObjectCommand({
                Bucket: this.bucket,
                Key: this.key(key),
                Body: await fs.readFile(path.join(this.seedDir, key)),
                ContentType: mimeFor(key),
                CacheControl: key.startsWith(PRIVATE_PREFIX) ? 'private, no-store' : 'public, max-age=604800',
              }),
            );
            done++;
          } catch (e) {
            failed++;
            if (failed <= 5) this.logger.error(`S3 seed failed for "${key}" - ${this.errText(e)}`);
          }
        }),
      );
    }
    if (keys.length === 0) return; // nothing was shipped: do NOT write the marker, or files added later would never be uploaded
    if (failed === 0) {
      try {
        await this.s3!.send(new PutObjectCommand({ Bucket: this.bucket, Key: this.key(SEED_MARKER), Body: new Date().toISOString(), ContentType: 'text/plain' }));
      } catch (e) {
        this.logger.error(`S3 seed marker could not be written - ${this.errText(e)}`);
        return;
      }
      this.logger.log(`S3 seeding complete: ${done} files uploaded`);
    } else {
      this.logger.error(`S3 seeding INCOMPLETE: ${done} uploaded, ${failed} failed (will retry on next start)`);
    }
  }

  /** Streams one stored file from the bucket (null = not found). Honors If-None-Match so browsers can revalidate cheaply. */
  async openS3(rel: string, ifNoneMatch?: string): Promise<S3File | null> {
    if (this.driver !== 's3' || !this.resolveSafe(rel) || rel.split('/').some((seg) => seg.startsWith('.'))) return null;
    try {
      const out = await this.s3!.send(new GetObjectCommand({ Bucket: this.bucket, Key: this.key(rel), IfNoneMatch: ifNoneMatch || undefined }));
      return {
        notModified: false,
        body: out.Body as Readable,
        contentType: mimeFor(rel) !== 'application/octet-stream' ? mimeFor(rel) : out.ContentType || 'application/octet-stream',
        contentLength: out.ContentLength,
        etag: out.ETag,
        lastModified: out.LastModified,
      };
    } catch (e: any) {
      const status = e?.$metadata?.httpStatusCode;
      if (status === 304) return { notModified: true, body: null, contentType: '', etag: ifNoneMatch };
      if (status === 404 || e?.name === 'NoSuchKey' || e?.name === 'NotFound') return null;
      this.logger.error(`S3 read failed for "${rel}" - ${this.errText(e)}`);
      return null;
    }
  }

  // ---------- type detection (by content, never by extension) ----------
  detectImage(b: Buffer): Detected | null {
    if (b.length < 12) return null;
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
    if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
    const head = b.subarray(0, 6).toString('latin1');
    if (head === 'GIF87a' || head === 'GIF89a') return { mime: 'image/gif', ext: 'gif' };
    if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
    return null;
  }

  /** Windows .ico (00 00 01 00 + image count) – only accepted for the site favicon. */
  detectIco(b: Buffer): Detected | null {
    if (b.length < 22) return null;
    if (b[0] === 0x00 && b[1] === 0x00 && b[2] === 0x01 && b[3] === 0x00 && b.readUInt16LE(4) > 0) return { mime: 'image/x-icon', ext: 'ico' };
    return null;
  }

  detectDocument(b: Buffer, originalName: string): Detected | null {
    if (b.length < 8) return null;
    if (b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
    const lower = (originalName || '').toLowerCase();
    if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04 && lower.endsWith('.docx')) {
      return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' };
    }
    if (b.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) && lower.endsWith('.doc')) {
      return { mime: 'application/msword', ext: 'doc' };
    }
    return null;
  }

  // ---------- processing ----------
  /**
   * Validates one picture and makes it light: fitted inside maxWidth x maxHeight (shape kept, never enlarged; maxHeight null = only the width is limited,
   * used for hero pictures), turned upright, and saved again at IMAGE_QUALITY. A picture that is already small AND light is stored as uploaded.
   */
  private async processImage(file: Express.Multer.File, maxWidth: number, allowIco = false, maxHeight: number | null = maxWidth): Promise<{ buffer: Buffer; ext: string }> {
    if (!file?.buffer?.length) throw new BadRequestException('ملف فارغ');
    if (file.size > uploadLimits.imageBytes) throw new BadRequestException(`الصورة ${file.originalname} تتجاوز ${uploadLimits.imageMb} ميغابايت`);
    if (allowIco) {
      const ico = this.detectIco(file.buffer);
      if (ico) return { buffer: file.buffer, ext: ico.ext }; // stored as uploaded (sharp cannot read .ico)
    }
    const det = this.detectImage(file.buffer);
    if (!det) throw new BadRequestException(`الملف ${file.originalname} ليس صورة مدعومة (${allowIco ? 'ICO, ' : ''}JPG, PNG, WEBP, GIF)`);
    if (!sharp || det.ext === 'gif') return { buffer: file.buffer, ext: det.ext };
    try {
      const meta = await sharp(file.buffer, { failOn: 'error' }).metadata();
      if ((meta.pages ?? 1) > 1) return { buffer: file.buffer, ext: det.ext }; // animated: stored as uploaded
      const orientation = meta.orientation ?? 1;
      const turned = orientation > 1; // phone photos carry a "rotate me" flag
      // the size the picture will have once it is upright (a photo turned by 90 degrees swaps its width and height)
      const [w, h] = orientation >= 5 ? [meta.height ?? 0, meta.width ?? 0] : [meta.width ?? 0, meta.height ?? 0];
      const inside = w <= maxWidth && (maxHeight == null || h <= maxHeight);
      const heavy = file.buffer.length > REENCODE_ABOVE_BYTES;
      if (inside && !turned && !heavy) {
        // Already small and light: stored exactly as uploaded. (A PNG is only repacked losslessly, and only when that makes it smaller.)
        if (det.ext !== 'png') return { buffer: file.buffer, ext: det.ext };
        const packed = await sharp(file.buffer, { failOn: 'error' }).png({ compressionLevel: 9 }).toBuffer();
        return { buffer: packed.length < file.buffer.length ? packed : file.buffer, ext: det.ext };
      }
      // Too big (in pixels or in bytes) or needs turning: fit it inside the box (never up) and save it again lighter.
      let pipe = sharp(file.buffer, { failOn: 'error' }).rotate().resize({ width: maxWidth, height: maxHeight ?? undefined, fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' });
      let ext = det.ext;
      if (det.ext === 'jpg') pipe = pipe.jpeg({ quality: this.imageQuality, mozjpeg: true });
      else if (det.ext === 'png') pipe = pipe.png({ compressionLevel: 9, palette: false }); // lossless: transparency is kept
      else pipe = pipe.webp({ quality: this.imageQuality });
      let out = await pipe.toBuffer();
      // A big PNG photo (no transparency) is many times lighter as WebP and looks the same: use it when it saves at least 30%.
      if (det.ext === 'png' && !meta.hasAlpha && out.length > REENCODE_ABOVE_BYTES) {
        const asWebp = await sharp(out).webp({ quality: this.imageQuality }).toBuffer();
        if (asWebp.length < out.length * 0.7) { out = asWebp; ext = 'webp'; }
      }
      // never make a picture heavier than the one that was sent (only possible when it only needed turning / was already light)
      if (inside && out.length >= file.buffer.length && ext === det.ext) return { buffer: file.buffer, ext: det.ext };
      if (inside && !turned && out.length > file.buffer.length * 0.85) return { buffer: file.buffer, ext: det.ext }; // saved less than 15%: not worth losing quality
      return { buffer: out, ext };
    } catch {
      throw new BadRequestException(`الصورة ${file.originalname} تالفة أو غير قابلة للمعالجة`);
    }
  }

  private async writeNew(folder: string, ext: string, buffer: Buffer): Promise<string> {
    const rel = `${folder}/${randomUUID()}.${ext}`; // random names: no collisions, no guessing
    if (this.driver === 's3') {
      try {
        await this.s3!.send(
          new PutObjectCommand({
            Bucket: this.bucket,
            Key: this.key(rel),
            Body: buffer,
            ContentType: mimeFor(rel),
            CacheControl: rel.startsWith(PRIVATE_PREFIX) ? 'private, no-store' : publicCacheControl(rel),
          }),
        );
      } catch (e) {
        this.logger.error(`S3 upload failed for "${this.key(rel)}" - ${this.errText(e)}`);
        throw new BadGatewayException(`تعذر رفع الملف إلى التخزين (${(e as any)?.name ?? 'S3'})`);
      }
      return rel;
    }
    const abs = path.join(this.root, rel);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, buffer, { flag: 'wx' });
    return rel;
  }

  /**
   * Validate + compress + store one image; returns the relative path.
   * By default the picture is fitted inside 800 x 800 px. Pass `HERO_WIDTH, null` for a hero / banner picture (only the width is limited).
   */
  async saveImage(file: Express.Multer.File, folder: string, maxWidth = IMAGE_BOX, maxHeight: number | null = maxWidth): Promise<string> {
    const { buffer, ext } = await this.processImage(file, maxWidth, false, maxHeight);
    return this.writeNew(folder, ext, buffer);
  }

  /** Site favicon: same as saveImage but also accepts .ico, and is kept small. */
  async saveFavicon(file: Express.Multer.File, folder: string): Promise<string> {
    const { buffer, ext } = await this.processImage(file, 256, true);
    return this.writeNew(folder, ext, buffer);
  }

  /**
   * Validates ALL files first, then writes them; if any write fails everything written is removed,
   * so a failed request never leaves orphan files (SRS REL-NFR-001).
   */
  async saveImages(files: Express.Multer.File[], folder: string, maxWidth = IMAGE_BOX, maxHeight: number | null = maxWidth): Promise<string[]> {
    const processed: { buffer: Buffer; ext: string }[] = [];
    for (const f of files ?? []) processed.push(await this.processImage(f, maxWidth, false, maxHeight));
    const written: string[] = [];
    try {
      for (const p of processed) written.push(await this.writeNew(folder, p.ext, p.buffer));
      return written;
    } catch (e) {
      await this.removeMany(written);
      this.logger.error(`saveImages failed: ${(e as Error).message}`);
      throw new BadRequestException('تعذر حفظ الملفات');
    }
  }

  async saveDocument(file: Express.Multer.File, folder: string): Promise<string> {
    if (!file?.buffer?.length) throw new BadRequestException('ملف فارغ');
    if (file.size > MAX_DOC_BYTES) throw new BadRequestException('المستند يتجاوز 10 ميغابايت');
    const det = this.detectDocument(file.buffer, file.originalname);
    if (!det) throw new BadRequestException('نوع المستند غير مدعوم (PDF, DOC, DOCX)');
    return this.writeNew(folder, det.ext, file.buffer);
  }

  /** News PDF: content must carry %PDF- near the start (extension / client mime are never trusted). */
  async savePdf(file: Express.Multer.File, folder: string): Promise<string> {
    if (!file?.buffer?.length) throw new BadRequestException('ملف PDF فارغ');
    if (file.size > uploadLimits.pdfBytes) throw new BadRequestException(`ملف PDF يتجاوز ${uploadLimits.pdfMb} ميغابايت`);
    // the PDF spec allows junk (a BOM, blank lines) before the header: it only has to appear in the first 1024 bytes
    if (!file.buffer.subarray(0, 1024).toString('latin1').includes('%PDF-')) throw new BadRequestException('الملف ليس PDF صالحاً');
    return this.writeNew(folder, 'pdf', file.buffer);
  }

  // ---------- backups in the bucket ----------
  // Backups live at "<S3_PREFIX>/.backups/<name>". openS3() refuses every path with a segment that starts with a dot, so no file URL can ever reach them.
  private static readonly BACKUP_NAME = /^backup-\d{8}-\d{6}\.(json\.gz|files\.tar\.gz|meta\.json)$/;
  private bkey(name: string) {
    if (!FileStorageService.BACKUP_NAME.test(name)) throw new Error('invalid backup file name');
    return `${this.prefix}.backups/${name}`;
  }

  /**
   * Uploads a local file. Small files (the .meta.json) go up from memory, big ones are streamed (never read whole into memory).
   * When the storage says SlowDown / 503 the upload is tried again with growing pauses (2s, 4s, 8s ... up to 30s; S3_BACKUP_RETRIES, default 6 tries),
   * because a backup that already dumped the whole database should not be thrown away for one busy moment of the storage provider.
   * A failure keeps the provider's answer in the message and sets `.busy = true` when it was only a "too many requests" answer.
   */
  async backupPut(name: string, file: string): Promise<void> {
    if (!this.s3) throw new Error('S3 is not the active storage');
    const { size } = await fs.stat(file);
    const tries = Math.max(1, Number(process.env.S3_BACKUP_RETRIES) || 6);
    const client = (this.s3Once ??= new S3Client({ ...this.s3Cfg, maxAttempts: 1 }));
    let last: any;
    for (let i = 1; i <= tries; i++) {
      try {
        const Body = size <= 8 * 1024 * 1024 ? await fs.readFile(file) : createReadStream(file);
        await client.send(new PutObjectCommand({ Bucket: this.bucket, Key: this.bkey(name), Body, ContentLength: size, ContentType: 'application/octet-stream', CacheControl: 'private, no-store' }));
        if (i > 1) this.logger.log(`S3 upload of ${name} worked on try ${i}`);
        return;
      } catch (e) {
        last = e;
        if (!isS3Busy(e) || i === tries) break;
        const wait = Math.min(30_000, 1000 * 2 ** i) + Math.floor(Math.random() * 500);
        this.logger.warn(`S3 upload of ${name} - ${this.errText(e)}; trying again in ${Math.round(wait / 1000)}s (try ${i}/${tries})`);
        await sleep(wait);
      }
    }
    throw Object.assign(new Error(`S3 upload of ${name} failed - ${this.errText(last)}`), { busy: isS3Busy(last) });
  }

  /** names of every backup file in the bucket */
  async backupNames(): Promise<string[]> {
    if (!this.s3) return [];
    const out: string[] = [];
    let token: string | undefined;
    const base = `${this.prefix}.backups/`;
    do {
      const r = await this.s3.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: base, ContinuationToken: token }));
      for (const o of r.Contents ?? []) {
        const n = (o.Key ?? '').slice(base.length);
        if (FileStorageService.BACKUP_NAME.test(n)) out.push(n);
      }
      token = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (token);
    return out;
  }

  async backupStream(name: string): Promise<{ stream: Readable; size?: number }> {
    if (!this.s3) throw new Error('S3 is not the active storage');
    const o = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: this.bkey(name) }));
    return { stream: o.Body as Readable, size: o.ContentLength };
  }

  async backupText(name: string): Promise<string> {
    const { stream } = await this.backupStream(name);
    const chunks: Buffer[] = [];
    for await (const c of stream) chunks.push(Buffer.from(c));
    return Buffer.concat(chunks).toString('utf8');
  }

  async backupDelete(name: string): Promise<void> {
    if (this.s3) await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.bkey(name) })); // a missing key is not an error
  }

  // ---------- every stored file (used by the backup download) ----------
  /**
   * Relative paths of every uploaded file, from the disk folder or the bucket. Skips temp files, dot-files and the ".backups/" folder.
   * Names with characters resolveSafe() rejects are skipped too, so nothing outside the storage area can ever be listed.
   */
  async *listStoredFiles(): AsyncGenerator<string> {
    for await (const f of this.listStoredFilesWithSize()) yield f.rel;
  }

  /** the same files with their real size in bytes (what a backup of them weighs) */
  async *listStoredFilesWithSize(): AsyncGenerator<{ rel: string; size: number }> {
    const ok = (rel: string) => !rel.split('/').some((seg) => seg.startsWith('.')) && !!this.resolveSafe(rel);
    if (this.driver === 's3') {
      let token: string | undefined;
      do {
        const r = await this.s3!.send(new ListObjectsV2Command({ Bucket: this.bucket, Prefix: this.prefix, ContinuationToken: token }));
        for (const o of r.Contents ?? []) {
          const rel = (o.Key ?? '').slice(this.prefix.length);
          if (rel && !rel.endsWith('/') && ok(rel)) yield { rel, size: Number(o.Size ?? 0) };
        }
        token = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (token);
      return;
    }
    const walk = async function* (self: FileStorageService, dir: string, rel: string): AsyncGenerator<{ rel: string; size: number }> {
      let items;
      try { items = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const d of items.sort((a, b) => a.name.localeCompare(b.name))) {
        const r = rel ? `${rel}/${d.name}` : d.name;
        if (d.name.startsWith('.') || (!rel && d.name === 'tmp')) continue;
        if (d.isDirectory()) yield* walk(self, path.join(dir, d.name), r);
        else if (d.isFile() && ok(r)) { try { yield { rel: r, size: (await fs.stat(path.join(dir, d.name))).size }; } catch { /* vanished meanwhile */ } }
      }
    };
    yield* walk(this, this.root, '');
  }

  /** One stored file as a stream (null = gone or not allowed) */
  async openStored(rel: string): Promise<Readable | null> {
    if (this.driver === 's3') return (await this.openS3(rel))?.body ?? null;
    const abs = this.resolveSafe(rel);
    if (!abs) return null;
    try { await fs.access(abs); } catch { return null; }
    return createReadStream(abs);
  }

  // ---------- resized copies (?w=480) ----------
  private readonly cacheDir = path.resolve(process.env.IMAGE_CACHE_DIR || path.join(os.tmpdir(), 'news-image-cache'));
  private readonly variantJobs = new Map<string, Promise<{ abs: string; mime: string } | null>>();
  private variantActive = 0;
  private readonly variantWaiting: Array<() => void> = [];

  /** the allowed width that is the nearest one at or above the request (never smaller than asked) */
  snapWidth(w: number): number | null {
    if (!Number.isFinite(w) || w < 1) return null;
    return VARIANT_WIDTHS.find((x) => x >= w) ?? VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1];
  }

  private async withSlot<T>(fn: () => Promise<T>): Promise<T> {
    if (this.variantActive >= 2) await new Promise<void>((r) => this.variantWaiting.push(r)); // at most two pictures are decoded at once
    this.variantActive++;
    try { return await fn(); } finally { this.variantActive--; this.variantWaiting.shift()?.(); }
  }

  private async readSource(rel: string): Promise<Buffer | null> {
    if (this.driver === 's3') {
      const f = await this.openS3(rel);
      if (!f?.body) return null;
      const chunks: Buffer[] = [];
      for await (const c of f.body) chunks.push(Buffer.from(c));
      return Buffer.concat(chunks);
    }
    const abs = this.resolveSafe(rel);
    if (!abs) return null;
    try { return await fs.readFile(abs); } catch { return null; }
  }

  /**
   * A smaller copy of a public picture, made the first time it is asked for and kept in the cache folder (IMAGE_CACHE_DIR; it may be wiped at any
   * time: the copy is simply made again). Returns null when the original should be served instead (not a picture, animated, private, or the copy
   * would not be smaller). With `webp` the copy is WebP, which is much lighter than PNG / JPEG at the same look.
   */
  async variant(rel: string, width: number, webp: boolean): Promise<{ abs: string; mime: string } | null> {
    const w = this.snapWidth(width);
    if (!sharp || !w || this.isPrivate(rel) || !/\.(jpe?g|png|webp)$/i.test(rel) || !this.resolveSafe(rel)) return null;
    const key = `${w}${webp ? 'w' : 'o'}/${rel}`;
    const abs = path.join(this.cacheDir, key);
    const mime = webp ? 'image/webp' : mimeFor(rel);
    try { await fs.access(abs); return { abs, mime }; } catch { /* not made yet */ }
    try { await fs.access(abs + '.skip'); return null; } catch { /* no marker */ }
    let job = this.variantJobs.get(key);
    if (!job) {
      job = this.withSlot(async () => {
        const src = await this.readSource(rel);
        if (!src) return null;
        try {
          const meta = await sharp(src, { failOn: 'error' }).metadata();
          if ((meta.pages ?? 1) > 1) return null;
          let pipe = sharp(src, { failOn: 'error' }).rotate().resize({ width: w, withoutEnlargement: true });
          const ext = path.extname(rel).slice(1).toLowerCase();
          if (webp) pipe = pipe.webp({ quality: 80 });
          else if (ext === 'png') pipe = pipe.png({ compressionLevel: 9 });
          else if (ext === 'webp') pipe = pipe.webp({ quality: 80 });
          else pipe = pipe.jpeg({ quality: 80, mozjpeg: true });
          const out = await pipe.toBuffer();
          await fs.mkdir(path.dirname(abs), { recursive: true });
          if (out.length >= src.length) { await fs.writeFile(abs + '.skip', ''); return null; } // not worth it: the original is served
          const tmp = `${abs}.${randomUUID()}.tmp`;
          await fs.writeFile(tmp, out);
          await fs.rename(tmp, abs);
          return { abs, mime };
        } catch (e) {
          this.logger.warn(`resize failed for "${rel}" (${w}px): ${(e as Error)?.message ?? e}`);
          return null;
        }
      }).finally(() => this.variantJobs.delete(key));
      this.variantJobs.set(key, job);
    }
    return job;
  }

  // ---------- deletion ----------
  async remove(rel: string | null | undefined): Promise<boolean> {
    if (!rel) return true;
    const abs = this.resolveSafe(rel);
    if (!abs) return false;
    try {
      if (this.driver === 's3') {
        await this.s3!.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key(rel) })); // deleting a missing key is not an error
        return true;
      }
      await fs.unlink(abs);
      return true;
    } catch (e: any) {
      if (e.code === 'ENOENT') return true;
      // SRS 16: a failed physical delete is logged for manual follow-up and never blocks the operation
      this.logger.error(`MANUAL-CLEANUP: could not delete file "${rel}": ${e.message}`);
      return false;
    }
  }

  async removeMany(rels: (string | null | undefined)[]) {
    for (const r of rels) await this.remove(r);
  }

  // ---------- path safety ----------
  /** Maps a relative storage path to an absolute one, or null when it escapes the storage root. */
  resolveSafe(rel: string): string | null {
    if (!rel || rel.includes('\0') || !/^[A-Za-z0-9_\-./]+$/.test(rel)) return null;
    if (rel.split('/').some((seg) => seg === '..' || seg === '')) return null;
    const abs = path.resolve(this.root, rel);
    return abs.startsWith(this.root + path.sep) ? abs : null;
  }

  isPrivate(rel: string) {
    return rel.startsWith(PRIVATE_PREFIX);
  }

  /** Relative path -> public URL, e.g. news/abc.jpg -> /api/files/news/abc.jpg */
  url(rel: string | null | undefined): string | null {
    return rel ? `/api/files/${rel}` : null;
  }
}
