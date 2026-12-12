import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const lower = () => Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));
const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class RegisterDto {
  @trim() @IsString() @MinLength(2) @MaxLength(150) fullName: string;
  @lower() @IsEmail() @MaxLength(190) email: string;
  // bcrypt only uses the first 72 bytes
  @IsString() @MinLength(8, { message: 'كلمة المرور قصيرة: يجب ألا تقل عن 8 أحرف' }) @MaxLength(72) password: string;
  @IsOptional() @trim() @Matches(/^[0-9+()\-\s]{5,30}$/, { message: 'رقم الهاتف غير صالح: اكتب من 5 إلى 30 خانة من الأرقام والمسافات و + و ( ) و -' }) phone?: string;
}

export class LoginDto {
  @lower() @IsEmail() @MaxLength(190) email: string;
  @IsString() @MinLength(1) @MaxLength(72) password: string;
}

export class ForgotPasswordDto {
  @lower() @IsEmail() @MaxLength(190) email: string;
  @IsOptional() @IsIn(['ar', 'en']) lang?: string;
}

export class ResetPasswordDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/, { message: 'الرابط غير صالح أو غير مكتمل، انسخه كاملاً من الرسالة التي وصلتك' }) token: string;
  @IsString() @MinLength(8, { message: 'كلمة المرور قصيرة: يجب ألا تقل عن 8 أحرف' }) @MaxLength(72) password: string;
}
