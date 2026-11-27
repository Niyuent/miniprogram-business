import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { BizException, ReasonCode } from '../../common/exceptions/biz.exception';

export interface WxSession {
  openid: string;
  unionid: string | null;
}

export interface WxPhoneInfo {
  phoneNumber: string;
  purePhoneNumber: string;
  countryCode: string;
}

/**
 * 微信 code2session / access_token / 手机号换取。
 *
 * - 配置了 WX_APPID / WX_SECRET：走微信真实接口。
 * - 本地开发可设 WX_MODE=mock（仅非 production）。
 */
@Injectable()
export class WxService {
  private readonly logger = new Logger('Wx');
  private readonly appid: string;
  private readonly secret: string;
  private readonly mock: boolean;

  private accessToken = '';
  private accessTokenExpireAt = 0;

  constructor() {
    this.appid = process.env.WX_APPID ?? '';
    this.secret = process.env.WX_SECRET ?? '';
    this.mock =
      process.env.NODE_ENV !== 'production' &&
      String(process.env.WX_MODE || '').toLowerCase() === 'mock';

    if (this.mock) {
      this.logger.warn('WX_MODE=mock：本地用假 openid/手机号，切勿带到公网');
    } else if (!this.appid || !this.secret) {
      this.logger.warn(
        '微信登录未配置 WX_APPID / WX_SECRET：真实微信登录与手机号授权不可用。本地可设 WX_MODE=mock。',
      );
    }
  }

  async code2session(code: string): Promise<WxSession> {
    const trimmed = String(code || '').trim();
    if (!trimmed) {
      throw BizException.unauthorized(ReasonCode.INVALID_CREDENTIALS, '缺少微信登录 code');
    }

    if (this.mock || /^dev_mock_/i.test(trimmed)) {
      this.assertMockAllowed();
      const digest = createHash('sha256').update(trimmed).digest('hex').slice(0, 28);
      return { openid: `mock_${digest}`, unionid: null };
    }

    this.assertConfigured();

    const url =
      'https://api.weixin.qq.com/sns/jscode2session' +
      `?appid=${encodeURIComponent(this.appid)}&secret=${encodeURIComponent(this.secret)}` +
      `&js_code=${encodeURIComponent(trimmed)}&grant_type=authorization_code`;

    let j: { openid?: string; unionid?: string; errcode?: number; errmsg?: string };
    try {
      const res = await fetch(url);
      j = (await res.json()) as typeof j;
    } catch (e) {
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `微信登录服务不可用：${(e as Error).message}`,
      );
    }
    if (j.errcode || !j.openid) {
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `微信登录失败：${j.errmsg ?? 'unknown'}`,
      );
    }
    return { openid: j.openid, unionid: j.unionid ?? null };
  }

  /**
   * 手机号快速验证组件返回的 code → 真实手机号。
   * 文档：POST /wxa/business/getuserphonenumber
   */
  async getPhoneByCode(phoneCode: string): Promise<WxPhoneInfo> {
    const trimmed = String(phoneCode || '').trim();
    if (!trimmed) {
      throw BizException.badRequest(ReasonCode.INVALID_CREDENTIALS, '缺少手机号授权 code');
    }

    if (this.mock || /^dev_mock_phone/i.test(trimmed)) {
      this.assertMockAllowed();
      // 允许 mock 码里直接带手机号：dev_mock_phone_13800138000
      const embedded = trimmed.match(/1[3-9]\d{9}/)?.[0];
      const phone = embedded || process.env.MOCK_WX_PHONE || '13800138000';
      return { phoneNumber: phone, purePhoneNumber: phone, countryCode: '86' };
    }

    this.assertConfigured();
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/wxa/business/getuserphonenumber?access_token=${encodeURIComponent(token)}`;

    let j: {
      errcode?: number;
      errmsg?: string;
      phone_info?: {
        phoneNumber?: string;
        purePhoneNumber?: string;
        countryCode?: string;
      };
    };
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      j = (await res.json()) as typeof j;
    } catch (e) {
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `获取手机号失败：${(e as Error).message}`,
      );
    }

    if (j.errcode || !j.phone_info?.purePhoneNumber) {
      // access_token 过期时清缓存，下次重取
      if (j.errcode === 40001 || j.errcode === 42001) {
        this.accessToken = '';
        this.accessTokenExpireAt = 0;
      }
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `获取手机号失败：${j.errmsg ?? 'unknown'}`,
      );
    }

    return {
      phoneNumber: j.phone_info.phoneNumber || j.phone_info.purePhoneNumber,
      purePhoneNumber: j.phone_info.purePhoneNumber,
      countryCode: j.phone_info.countryCode || '86',
    };
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && now < this.accessTokenExpireAt - 60_000) {
      return this.accessToken;
    }

    const url =
      'https://api.weixin.qq.com/cgi-bin/token' +
      `?grant_type=client_credential&appid=${encodeURIComponent(this.appid)}` +
      `&secret=${encodeURIComponent(this.secret)}`;

    let j: { access_token?: string; expires_in?: number; errcode?: number; errmsg?: string };
    try {
      const res = await fetch(url);
      j = (await res.json()) as typeof j;
    } catch (e) {
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `获取 access_token 失败：${(e as Error).message}`,
      );
    }
    if (!j.access_token) {
      throw BizException.unauthorized(
        ReasonCode.INVALID_CREDENTIALS,
        `获取 access_token 失败：${j.errmsg ?? 'unknown'}`,
      );
    }

    this.accessToken = j.access_token;
    this.accessTokenExpireAt = now + (j.expires_in ?? 7200) * 1000;
    return this.accessToken;
  }

  private assertConfigured() {
    if (!this.appid || !this.secret) {
      throw BizException.forbidden(
        ReasonCode.FORBIDDEN_SCOPE,
        '微信登录未配置，请配置 WX_APPID / WX_SECRET，或本地开发设 WX_MODE=mock',
      );
    }
  }

  private assertMockAllowed() {
    if (process.env.NODE_ENV === 'production') {
      throw BizException.forbidden(ReasonCode.FORBIDDEN_SCOPE, '生产环境禁止 mock 微信登录');
    }
  }
}
