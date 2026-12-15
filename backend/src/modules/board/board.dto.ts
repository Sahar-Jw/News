import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AdminListQueryDto } from '../../common/dto/list-query.dto';

// multipart/form-data: every value is a string
const blankToNull = () => Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value));
const toBool = () => Transform(({ value }) => (value === 'true' || value === true || value === '1' ? true : value === 'false' || value === false || value === '0' ? false : value));
/** a position key; which keys exist is the list edited in Settings (Board of directors), checked by the service */
const POS = /^[a-z][a-z0-9_]{0,39}$/;

export class CreateBoardMemberDto {
  @IsString() @Matches(POS) position: string;
  @IsString() @MinLength(1) @MaxLength(255) nameAr: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) nameEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) jobTitleAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) jobTitleEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) bioAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) bioEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) dutiesAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) dutiesEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100) termLabel?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @toBool() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateBoardMemberDto {
  @IsOptional() @IsString() @Matches(POS) position?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) nameAr?: string;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) nameEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) jobTitleAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(255) jobTitleEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) bioAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) bioEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) dutiesAr?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100000) dutiesEn?: string | null;
  @blankToNull() @IsOptional() @IsString() @MaxLength(100) termLabel?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) sortOrder?: number;
  @toBool() @IsOptional() @IsBoolean() isActive?: boolean;
  /** true = delete the current picture (ignored when a new one is uploaded) */
  @toBool() @IsOptional() @IsBoolean() removePhoto?: boolean;
}

export class BoardAdminQueryDto extends AdminListQueryDto {
  @IsOptional() @IsString() @Matches(POS) position?: string;
}

/** the members in the order they should show (first = top): the manual order inside each position */
export class ReorderBoardDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @Type(() => Number) @IsInt({ each: true }) @Min(1, { each: true }) @Max(2147483647, { each: true }) ids: number[];
}
