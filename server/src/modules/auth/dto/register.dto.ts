import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

/**
 * 会员自助注册。
 *
 * 注册与登录严格分离：登录不会隐式创建账号，未注册手机号必须先调本接口。
 */
export class RegisterDto {
  @ApiProperty({ example: '13900000001', description: '11 位大陆手机号，同时作为登录凭据' })
  @IsString()
  @Matches(/^1[3-9]\d{9}$/, { message: '手机号格式不正确' })
  phone: string;

  @ApiPropertyOptional({ example: '小明', description: '昵称，留空则取手机号后四位' })
  @IsOptional()
  @IsString()
  @Length(1, 50)
  nickname?: string;

  @ApiPropertyOptional({ example: 'U1001', description: '会员邀请码，仅新用户首触归因' })
  @IsOptional()
  @IsString()
  @Length(1, 32)
  inviterCode?: string;
}
