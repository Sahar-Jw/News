import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { parseStringList } from '../../common/dto/form-transforms';
import { AdminListQueryDto, PublicListQueryDto } from '../../common/dto/list-query.dto';
import { COVER_LAYOUTS } from '../../common/utils/cover';
import { GALLERY_CATEGORIES, GALLERY_KINDS } from './gallery.entity';

/** multipart value: "" or missing = no committee */
const committeeId = () => Transform(({ value }) => (value === '' || value === null || value === undefined || value === 'null' ? null : Number(value)));

/** multipart value: "" = none */
const blankToNull = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value));
const KINDS = GALLERY_KINDS as unknown as string[];
const CATS = GALLERY_CATEGORIES as unknown as string[];

export class CreateGalleryDto {
  @IsOptional() @IsIn(KINDS) kind?: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) youtubeUrl?: string | null;
  @blankToNull() @IsOptional() @IsIn(CATS) category?: string | null;
  @committeeId() @IsOptional() @IsInt() @Max(2147483647) committeeId?: number | null;
  /** the cover: the path of a saved picture, or "new:<n>" for the n-th file uploaded with this request; empty = the first picture */
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) thumbnail?: string | null;
  /** card style of the cover, measured by the form: 'wide' | 'normal'; empty = not given */
  @blankToNull() @IsOptional() @IsIn(COVER_LAYOUTS as unknown as string[]) thumbnailLayout?: string | null;
  @IsString() @MinLength(1) @MaxLength(255) titleAr: string;
  /** optional */
  @IsOptional() @IsString() @MaxLength(255) titleEn?: string;
}

export class UpdateGalleryDto {
  @IsOptional() @IsIn(KINDS) kind?: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) youtubeUrl?: string | null;
  @blankToNull() @IsOptional() @IsIn(CATS) category?: string | null;
  @committeeId() @IsOptional() @IsInt() @Max(2147483647) committeeId?: number | null;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) titleAr?: string;
  @IsOptional() @IsString() @MaxLength(255) titleEn?: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) thumbnail?: string | null;
  /** card style of the cover, measured by the form: 'wide' | 'normal'; empty = not given */
  @blankToNull() @IsOptional() @IsIn(COVER_LAYOUTS as unknown as string[]) thumbnailLayout?: string | null;
  @IsOptional() @Transform(parseStringList) @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(500, { each: true }) keepImages?: string[];
}

/** filters of the Gallery table in Settings: what the item holds (pictures / a video), its classification and its committee */
export class GalleryAdminQueryDto extends AdminListQueryDto {
  @IsOptional() @IsIn(['photos', 'video']) type?: string;
  @IsOptional() @IsIn(CATS) category?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Max(2147483647) committeeId?: number;
}

export class PublicGalleryQueryDto extends PublicListQueryDto {
  @IsOptional() @IsIn(['ar', 'en']) lang?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Max(2147483647) committeeId?: number;
  /** photos | video */
  @IsOptional() @IsIn(KINDS) type?: string;
  @IsOptional() @IsIn(CATS) category?: string;
  /** archive year (the year the album / video was added) */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1900) @Max(2100) year?: number;
}
