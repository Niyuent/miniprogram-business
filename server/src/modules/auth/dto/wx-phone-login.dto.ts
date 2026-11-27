import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';

/** 微信手机号一键登录：getPhoneNumber 的 code + 可选 wx.login code */
export class WxPhoneLoginDto {
  @ApiProperty({
    description: 'button open-type=getPhoneNumber 回调里的 code（5 分钟内有效、一次性）',
    example: 'e31968a7f94cc5ee25fafc2aef2773f0bb8c3937b22520eb8ee345274d00c144',
  })
  @IsString()
  @Length(1, 256)
  phoneCode!: string;

  @ApiPropertyOptional({
    description: '可选：uni.login 的 code，用于绑定 openid',
    example: '081abcdefghijklmnopqrstuvwxyz',
  })
  @IsOptional()
  @IsString()
  @Length(1, 128)
  code?: string;

  @ApiPropertyOptional({
    description: '邀请码（会员分享带上的 U{userId}）；仅新用户首触记录',
    example: 'U1024',
  })
  @IsOptional()
  @IsString()
  @Length(1, 32)
  inviterCode?: string;
}
