import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Language, NewsStatus, SPECIAL_CATEGORY_CODES, Visibility } from '../../common/constants';
import { AdminListQueryDto, PublicListQueryDto } from '../../common/dto/list-query.dto';
import { NEWS_CATEGORY_KEYS } from '../../common/news-categories';
import { COVER_LAYOUTS } from '../../common/utils/cover';

/** multipart/form-data sends everything as strings, so booleans/arrays need explicit parsing. */
const toBool = () =>
  Transform(({ value }) => (value === 'true' || value === true || value === '1' || value === 1 ? true : value === 'false' || value === false || value === '0' || value === 0 ? false : value));
const emptyToNull = () => Transform(({ value }) => (value === '' ? null : value));

function parseList(value: any): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    const t = value.trim();
    if (t.startsWith('[')) {
      try {
        const arr = JSON.parse(t);
        if (Array.isArray(arr)) return arr.map(String);
      } catch {
        /* fall through to comma-separated */
      }
    }
    return t.split(/[,،]/).map((s) => s.trim()).filter(Boolean);
  }
  return value;
}
const toList = () => Transform(({ value }) => parseList(value));

export class CreateNewsDto {
  @IsString() @MinLength(1) @MaxLength(255) title: string;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(500) subject?: string | null;

  /** Special section form: pins main_category to this reserved code. */
  @IsOptional() @emptyToNull() @IsIn(SPECIAL_CATEGORY_CODES) section?: string;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(100) mainCategory?: string;
  /** Sent by a page that owns one fixed main category (board, committees ...): the server pins the main category to it and refuses any other. */
  @IsOptional() @emptyToNull() @IsIn(NEWS_CATEGORY_KEYS) categoryKey?: string;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(100) subcategory?: string | null;

  @IsOptional() @toList() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(100, { each: true }) topics?: string[];
  @IsOptional() @emptyToNull() @IsString() @MaxLength(1_000_000) body?: string | null;
  /** Any YouTube link; validated and normalised in the service. Empty = no video. */
  @IsOptional() @emptyToNull() @IsString() @MaxLength(255) youtubeUrl?: string | null;

  @IsOptional() @emptyToNull() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number | null;
  @IsOptional() @toBool() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @emptyToNull() @IsDateString() publishAt?: string | null;
  @IsOptional() @emptyToNull() @Matches(/^\d{4}-\d{2}-\d{2}$/) finishAt?: string | null;
  @IsOptional() @IsIn(Object.values(NewsStatus)) status?: NewsStatus;
  /** Defaults to Arabic when omitted. */
  @IsOptional() @IsIn(Object.values(Language)) language?: Language;
  @IsOptional() @IsIn(Object.values(Visibility)) visibility?: Visibility;
  /** The picture chosen as the cover: "new:<n>" = the n-th uploaded file. Empty = the first picture. */
  @IsOptional() @emptyToNull() @IsString() @MaxLength(500) thumbnail?: string | null;
  /** Card style of the cover (measured by the form). Empty = not given. */
  @IsOptional() @emptyToNull() @IsIn(COVER_LAYOUTS) thumbnailLayout?: string | null;
}

/** All fields optional on update; language stays optional too. */
export class UpdateNewsDto {
  // left out = unchanged; an explicit null is refused (@IsOptional would let it through to the service, which crashed on it)
  @ValidateIf((_o, v) => v !== undefined) @IsString() @MinLength(1) @MaxLength(255) title?: string;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(500) subject?: string | null;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(100) mainCategory?: string;
  /** See CreateNewsDto.categoryKey: the record must already belong to this category and keeps it. */
  @IsOptional() @emptyToNull() @IsIn(NEWS_CATEGORY_KEYS) categoryKey?: string;
  @IsOptional() @emptyToNull() @IsString() @MaxLength(100) subcategory?: string | null;
  @IsOptional() @toList() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(100, { each: true }) topics?: string[];
  @IsOptional() @emptyToNull() @IsString() @MaxLength(1_000_000) body?: string | null;
  /** Any YouTube link; validated and normalised in the service. Empty = no video. */
  @IsOptional() @emptyToNull() @IsString() @MaxLength(255) youtubeUrl?: string | null;
  @IsOptional() @emptyToNull() @Type(() => Number) @IsInt() @Min(1) @Max(5) rating?: number | null;
  @IsOptional() @toBool() @IsBoolean() isFeatured?: boolean;
  @IsOptional() @emptyToNull() @IsDateString() publishAt?: string | null;
  @IsOptional() @emptyToNull() @Matches(/^\d{4}-\d{2}-\d{2}$/) finishAt?: string | null;
  @IsOptional() @IsIn(Object.values(NewsStatus)) status?: NewsStatus;
  @IsOptional() @IsIn(Object.values(Language)) language?: Language;
  @IsOptional() @IsIn(Object.values(Visibility)) visibility?: Visibility;
  /** The picture chosen as the cover: a kept path or "new:<n>". Empty = the first picture. Undefined = leave the order alone. */
  @IsOptional() @emptyToNull() @IsString() @MaxLength(500) thumbnail?: string | null;
  /** Card style of the cover (measured by the form). Undefined = keep (while the cover is the same picture). */
  @IsOptional() @emptyToNull() @IsIn(COVER_LAYOUTS) thumbnailLayout?: string | null;
  /** Existing image paths to keep; anything not listed is removed (undefined = keep all). */
  @IsOptional() @toList() @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(500, { each: true }) keepImages?: string[];
  /** Existing PDF paths to keep; anything not listed is removed (undefined = keep all). */
  @IsOptional() @toList() @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(500, { each: true }) keepPdfs?: string[];
  /** true = delete the current PDF (a newly uploaded PDF replaces it anyway). */
  @IsOptional() @toBool() @IsBoolean() removePdf?: boolean;
}

export class NewsAdminQueryDto extends AdminListQueryDto {
  @IsOptional() @IsIn(Object.values(Language)) language?: Language;
  @IsOptional() @IsIn(Object.values(NewsStatus)) status?: NewsStatus;
  @IsOptional() @IsIn(Object.values(Visibility)) visibility?: Visibility;
  /** A reserved code (special section) or the word "regular" for ordinary news. */
  @IsOptional() @IsString() @MaxLength(100) section?: string;
  @IsOptional() @IsString() @MaxLength(100) mainCategory?: string;
  /** one of the fixed main categories (chamber, board, ...): matches its Arabic and English label */
  @IsOptional() @IsIn(NEWS_CATEGORY_KEYS) categoryKey?: string;
  @IsOptional() @IsString() @MaxLength(100) subcategory?: string;
  @IsOptional() @IsString() @MaxLength(100) topic?: string;
  @IsOptional() @toBool() @IsBoolean() isFeatured?: boolean;
}

export class BulkDeleteDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @Type(() => Number) @IsInt({ each: true }) @Min(1, { each: true }) @Max(2147483647, { each: true }) ids: number[];
}

export class PublicNewsQueryDto extends PublicListQueryDto {
  @IsOptional() @IsIn(Object.values(Language)) lang?: Language;
  @IsOptional() @IsString() @MaxLength(100) category?: string;
  @IsOptional() @IsString() @MaxLength(100) subcategory?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  /** comma-separated topics: matches news that has at least one of them */
  @IsOptional() @IsString() @MaxLength(500) topics?: string;
  /** comma-separated topics: matches news that has ALL of them (combined with `topics` when both are sent) */
  @IsOptional() @IsString() @MaxLength(500) topicsAll?: string;
  /** publish date range, inclusive (YYYY-MM-DD) */
  @IsOptional() @IsDateString({ strict: true }, { message: 'تاريخ «من» غير صالح، استخدم الصيغة YYYY-MM-DD مثل 2026-12-31' }) dateFrom?: string;
  @IsOptional() @IsDateString({ strict: true }, { message: 'تاريخ «إلى» غير صالح، استخدم الصيغة YYYY-MM-DD مثل 2026-12-31' }) dateTo?: string;
  /** "true" = only news that has a YouTube link (the Media Center video tab) */
  @IsOptional() @IsIn(['true']) hasVideo?: string;
  /** "true" = only news that contain "كلمة رئيس الغرفة" (the chairman's word card on the home page) */
  @IsOptional() @IsIn(['true']) chairmanWord?: string;
  /** newest (default) | oldest | views */
  @IsOptional() @IsIn(['newest', 'oldest', 'views']) sort?: 'newest' | 'oldest' | 'views';
}

export class SearchQueryDto extends PublicNewsQueryDto {}

export class LangQueryDto {
  @IsOptional() @IsIn(Object.values(Language)) lang?: Language;
}
