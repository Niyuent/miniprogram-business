import { Body, Controller, Get, Ip, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AllowPasswordChangeRequired } from '../../common/decorators/allow-password-change.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimitService } from '../../common/services/rate-limit.service';
import { CurrentUser } from './current-user.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { PhoneLoginDto } from './dto/phone-login.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { UserLoginDto } from './dto/user-login.dto';
import { WxPhoneLoginDto } from './dto/wx-phone-login.dto';
import { JwtPayload } from './jwt-payload';

/**
 * 认证与账号
 *
 * 除 login 外全部依赖全局 JwtAuthGuard（见 app.module.ts 的 APP_GUARD），
 * `profile` 的资料一律从 JWT 里的 sub 反查，不信任何前端传入的 userId。
 *
 * S1 收口（docs/06 S1-C1）：原 `POST /auth/dev-token` 调试端点已随登录页上线删除，
 * 调试一律走真实 `/auth/login`，不再存在「绕过口令直接签发 token」的后门。
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimit: RateLimitService,
  ) {}

  @Post('login')
  @Public()
  @ApiOperation({ summary: '账号密码登录，返回 token + 角色 + 权限码 + 商家上下文' })
  login(@Body() dto: LoginDto, @Ip() ip: string) {
    return this.auth.login(dto.username, dto.password, ip);
  }

  @Post('user-login')
  @Public()
  @ApiOperation({ summary: 'C 端登录（微信 code2session → 签发 C 端 JWT，仅可访问 /h5/**）' })
  userLogin(@Body() dto: UserLoginDto, @Ip() ip: string) {
    // 公开登录接口限流：同 IP 每分钟最多 20 次（防爆破 / 灌水）
    this.rateLimit.check(`user-login:${ip ?? 'unknown'}`, 20, 60 * 1000);
    return this.auth.userLogin(dto.code, ip, dto.inviterCode);
  }

  @Post('wx-phone-login')
  @Public()
  @ApiOperation({
    summary: '微信手机号一键登录（getPhoneNumber code → 换号 → 登录/自动开会员）',
    description:
      '前端 button open-type=getPhoneNumber 拿到 phoneCode；可选附带 uni.login code 绑定 openid。命中商家账号进商家端，否则自动开/进会员端。',
  })
  wxPhoneLogin(@Body() dto: WxPhoneLoginDto, @Ip() ip: string) {
    this.rateLimit.check(`wx-phone-login:${ip ?? 'unknown'}`, 20, 60 * 1000);
    return this.auth.wxPhoneLogin(dto.phoneCode, dto.code, dto.inviterCode, ip);
  }

  @Post('register')
  @Public()
  @ApiOperation({
    summary: '会员自助注册：手机号 + 昵称，注册成功即签发会员令牌',
    description: '已注册手机号返回 409 PHONE_REGISTERED；登录不会再隐式创建账号。',
  })
  register(@Body() dto: RegisterDto, @Ip() ip: string) {
    this.rateLimit.check(`register:${ip ?? 'unknown'}`, 10, 60 * 1000);
    return this.auth.register(dto.phone, dto.nickname, dto.inviterCode);
  }

  @Post('phone-login')
  @Public()
  @ApiOperation({
    summary: '手机号登录（会员与商家共用）：命中商家账号进商家端，否则进入已注册会员',
    description: '短信验证码上线前的方案；未注册手机号返回 404，请先调用 /auth/register。',
  })
  phoneLogin(@Body() dto: PhoneLoginDto, @Ip() ip: string) {
    this.rateLimit.check(`phone-login:${ip ?? 'unknown'}`, 20, 60 * 1000);
    return this.auth.phoneLogin(dto.phone, ip);
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前登录账号信息（含商家、门店、角色、权限码）' })
  profile(@CurrentUser() user: JwtPayload) {
    return this.auth.profile(user.sub);
  }

  @Get('permissions')
  @ApiBearerAuth()
  @ApiOperation({ summary: '当前账号的角色码与权限码列表' })
  permissions(@CurrentUser() user: JwtPayload) {
    return this.auth.permissions(user.sub);
  }

  @Put('password')
  @ApiBearerAuth()
  // 必须放开：否则 must_change_password=true 的账号会被自己的强制改密策略锁死
  @AllowPasswordChangeRequired()
  @ApiOperation({
    summary: '修改当前账号密码（需校验原密码）',
    description: '这是 must_change_password=true 的账号唯一能调用的接口，改密成功后自动解除限制。',
  })
  updatePassword(@CurrentUser() user: JwtPayload, @Body() dto: UpdatePasswordDto) {
    return this.auth.updatePassword(user.sub, dto);
  }
}
