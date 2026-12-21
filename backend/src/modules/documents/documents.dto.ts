import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { parseStringList } from '../../common/dto/form-transforms';
import { AdminListQueryDto } from '../../common/dto/list-query.dto';
import { DOCUMENT_KINDS, DOCUMENT_SUBTYPES } from './document.entity';

// these DTOs arrive as multipart/form-data, so every value is a string
const blankToNull = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value));
const toBool = () => Transform(({ value }) => (value === 'true' || value === true || value === '1' ? true : value === 'false' || value === false || value === '0' ? false : value));

export class CreateDocumentDto {
  @IsIn(DOCUMENT_KINDS as unknown as string[]) kind: string;
  @blankToNull() @IsOptional() @IsIn(DOCUMENT_SUBTYPES as unknown as string[]) subtype?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(50) docNumber?: string | null;
  @IsString() @MinLength(1) @MaxLength(255) titleAr: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) titleEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(5000) summaryAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(5000) summaryEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(150) issuerAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(150) issuerEn?: string | null;
  @blankToNull() @IsOptional() @IsDateString() docDate?: string | null;
  @toBool() @IsOptional() @IsBoolean() isActive?: boolean;
  /** the cover: a kept picture's path or "new:<n>"; empty = the first picture */
  @IsOptional() @IsString() @MaxLength(500) thumbnail?: string;
  @IsOptional() @IsIn(['wide', 'normal', '']) thumbnailLayout?: string;
}

export class UpdateDocumentDto {
  @IsOptional() @IsIn(DOCUMENT_KINDS as unknown as string[]) kind?: string;
  @blankToNull() @IsOptional() @IsIn(DOCUMENT_SUBTYPES as unknown as string[]) subtype?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(50) docNumber?: string | null;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) titleAr?: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) titleEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(5000) summaryAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(5000) summaryEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(150) issuerAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(150) issuerEn?: string | null;
  @blankToNull() @IsOptional() @IsDateString() docDate?: string | null;
  @toBool() @IsOptional() @IsBoolean() isActive?: boolean;
  /** the cover: a kept picture's path or "new:<n>"; empty = the first picture */
  @IsOptional() @IsString() @MaxLength(500) thumbnail?: string;
  @IsOptional() @IsIn(['wide', 'normal', '']) thumbnailLayout?: string;
  /** edit: the saved pictures to keep (the others are removed) */
  @IsOptional() @Transform(parseStringList) @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(500, { each: true }) keepImages?: string[];
  /** edit: remove the current PDF */
  @toBool() @IsOptional() @IsBoolean() removePdf?: boolean;
}

export class DocumentsAdminQueryDto extends AdminListQueryDto {
  @IsOptional() @IsIn(DOCUMENT_KINDS as unknown as string[]) kind?: string;
}

export class PublicDocumentsQueryDto {
  @IsOptional() @IsIn(DOCUMENT_KINDS as unknown as string[]) kind?: string;
  /** "official" = only decisions, circulars, laws and guides (when no kind is chosen); omitted = every kind (the Library) */
  @IsOptional() @IsIn(['official']) scope?: string;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsIn(DOCUMENT_SUBTYPES as unknown as string[]) subtype?: string;
  /** several kinds at once, comma separated (the library's "media materials" = press + mediakit) */
  @IsOptional() @IsString() @MaxLength(200) kinds?: string;
  /** "oldest" lists the oldest first (default: newest first) */
  @IsOptional() @IsIn(['newest', 'oldest']) sort?: string;
  /** issuer as shown on the page (matches the Arabic or English issuer text exactly) */
  @IsOptional() @IsString() @MaxLength(150) issuer?: string;
  /** document date range, YYYY-MM-DD */
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Max(100000) @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
  @IsOptional() @IsIn(['ar', 'en']) lang?: string;
}
