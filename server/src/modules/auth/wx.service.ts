import { Injectable, Logger } from '@nestjs/common';
import { BizException, ReasonCode } from '../../common/exceptions/biz.exception';

export interface WxSession {
  openid: string;
  unionid: string | null;
}

/**
 * 微信 code2session。
 *
 * 只走微信开放平台的真实接口，不提供模拟登录模式。
 * 未配置 WX_APPID / WX_SECRET 时服务仍可启动（手机号登录与注册不依赖微信），
 * 但 /auth/user-login 会明确报错，避免测试期留下可绕过身份校验的后门。
 */
@Injectable()
export class WxService {
  private readonly logger = new Logger('Wx');
  private readonly appid: string;
  private readonly secret: string;

  constructor() {
    this.appid = process.env.WX_APPID ?? '';
    this.secret = process.env.WX_SECRET ?? '';
    if (!this.appid || !this.secret) {
      this.logger.warn(
        '微信登录未配置 WX_APPID / WX_SECRET：/auth/user-login 不可用；手机号登录与注册不受影响。',
      );
    }
  }

  async code2session(code: string): Promise<WxSession> {
    if (!this.appid || !this.secret) {
      throw BizException.forbidden(
        ReasonCode.FORBIDDEN_SCOPE,
        '微信登录未配置，请使用手机号登录或注册',
      );
    }

    const url =
      'https://api.weixin.qq.com/sns/jscode2session' +
      `?appid=${encodeURIComponent(this.appid)}&secret=${encodeURIComponent(this.secret)}` +
      `&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`;

    let j: { openid?: string; unionid?: string; errcode?: number; errmsg?: string };
    try {
      const res = await fetch(url);
      j = (await res.json()) as typeof j;
    } catch (e) {
      throw BizException.unauthorized(ReasonCode.INVALID_CREDENTIALS, `微信登录服务不可用：${(e as Error).message}`);
    }
    if (j.errcode || !j.openid) {
      throw BizException.unauthorized(ReasonCode.INVALID_CREDENTIALS, `微信登录失败：${j.errmsg ?? 'unknown'}`);
    }
    return { openid: j.openid, unionid: j.unionid ?? null };
  }
}
