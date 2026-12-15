import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, ValidateIf, registerDecorator, ValidationArguments } from 'class-validator';
import { PHONE_PROBLEMS_AR, checkWhatsappNumber } from '../../common/utils/whatsapp-number';
import { AdminListQueryDto } from '../../common/dto/list-query.dto';

/** "+963 9xx-xxx xxx", "00963…", full-width digits… -> "+9639xxxxxxxx"; empty -> undefined (no number). Anything else is left for the validator to refuse. */
export const normalizePhone = (value: unknown) => {
  if (typeof value !== 'string') return value;
  let v = value.trim().replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  v = v.replace(/[\s\-().]/g, '');
  if (!v) return undefined;
  if (v.startsWith('00')) v = `+${v.slice(2)}`;
  // a valid number is stored in one canonical form (E.164), whatever way it was typed
  const c = checkWhatsappNumber(v);
  return c.ok ? c.e164 : v;
};
export const PHONE_MESSAGE = PHONE_PROBLEMS_AR.format;

/** A real mobile number: real country code, the length and prefix of that country's numbering plan, not a landline. The message says which of these failed. */
export function IsRealWhatsappNumber() {
  return (target: object, propertyName: string) => registerDecorator({
    name: 'isRealWhatsappNumber', target: target.constructor, propertyName,
    validator: {
      validate: (value: unknown) => checkWhatsappNumber(value).ok,
      defaultMessage: (args?: ValidationArguments) => { const c = checkWhatsappNumber(args?.value); return 'problem' in c ? PHONE_PROBLEMS_AR[c.problem] : PHONE_MESSAGE; },
    },
  });
}

const toBool = () => Transform(({ value }) => (value === 'true' || value === true || value === '1' ? true : value === 'false' || value === false || value === '0' ? false : value));

export class SubscribeDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() @MaxLength(190) email: string;
  @IsOptional() @IsIn(['ar', 'en']) lang?: string;
  /** Newsletter topics; empty / missing = everything. */
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(100, { each: true }) topics?: string[];
  /** Optional WhatsApp number (international format): the subscriber then also gets the news on WhatsApp. */
  @IsOptional() @Transform(({ value }) => normalizePhone(value)) @IsRealWhatsappNumber() phone?: string;
}

export class ManageLinkDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value)) @IsEmail() @MaxLength(190) email: string;
  @IsOptional() @IsIn(['ar', 'en']) lang?: string;
}

export class TokenDto {
  @IsString() @Matches(/^[a-f0-9]{48}$/, { message: 'الرابط غير صالح أو غير مكتمل، انسخه كاملاً من الرسالة التي وصلتك' }) token: string;
}

export class PreferencesDto extends TokenDto {
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(100, { each: true }) topics: string[];
  /** Missing = keep the number; "" = remove it; otherwise the new number. */
  @IsOptional() @Transform(({ value }) => (typeof value === 'string' && !value.trim() ? null : normalizePhone(value))) @ValidateIf((_o, v) => v !== null) @IsRealWhatsappNumber() phone?: string | null;
}

export class SubscribersQueryDto extends AdminListQueryDto {
  @IsOptional() @toBool() @IsBoolean() isVerified?: boolean;
  @IsOptional() @toBool() @IsBoolean() isActive?: boolean;
}

export class SetActiveDto {
  @IsBoolean() isActive: boolean;
}
