import { homeOf, useSessionStore, type MiniRole } from '@/stores/session';
import { request } from '@/utils/request';

interface LoginResult {
  accessToken: string;
  role?: MiniRole;
}

export interface BootstrapResult {
  role: MiniRole;
  profile?: { name?: string; avatar?: string | null; phone?: string | null };
  merchant?: { id: number; name: string; storeId: number | null } | null;
  tabs?: string[];
  /** 手机号在另一侧也有账号时可切换身份（会员↔商家） */
  switchable?: boolean;
}

let authEpoch = 0;

/** 退出时作废还没返回的登录请求，避免清掉 token 后又被送回页面。 */
export function cancelPendingLogin() {
  authEpoch += 1;
}

function mockWxCode() {
  return `dev_mock_${Date.now()}`;
}

/** 取微信登录 code；开发者工具未登录或 H5 时回退假 code，配合后端 WX_MODE=mock。 */
function wxCode(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof uni.login !== 'function') {
      resolve(mockWxCode());
      return;
    }
    uni.login({
      provider: 'weixin',
      success(res) {
        if (res.code) resolve(res.code);
        else resolve(mockWxCode());
      },
      fail(err) {
        const msg = String(err?.errMsg || '');
        if (/access_token missing|需要重新登录|login:fail|not support/i.test(msg)) {
          resolve(mockWxCode());
          return;
        }
        reject(new Error(msg || '微信登录失败'));
      },
    });
  });
}

async function enterWithToken(accessToken: string, epoch: number): Promise<void> {
  if (epoch !== authEpoch) return;
  const session = useSessionStore();
  session.setToken(accessToken);
  let boot: BootstrapResult;
  try {
    boot = await request<BootstrapResult>({
      url: '/mini/bootstrap',
      redirectOn401: false,
    });
  } catch (error) {
    session.clear();
    throw error;
  }
  if (boot?.role !== 'merchant' && boot?.role !== 'member') {
    session.clear();
    throw new Error('bootstrap 未返回角色');
  }
  if (epoch !== authEpoch) {
    session.clear();
    return;
  }
  session.applyBootstrap(boot);
  await new Promise<void>((resolve, reject) => {
    uni.reLaunch({
      url: homeOf(boot.role),
      success: () => resolve(),
      fail: (err) => reject(new Error(err.errMsg || '页面跳转失败')),
    });
  });
}

/**
 * 微信手机号一键登录：
 * getPhoneNumber 的 phoneCode + uni.login code → /auth/wx-phone-login。
 */
export async function wxPhoneLoginAndRoute(phoneCode: string): Promise<void> {
  const epoch = authEpoch;
  const code = await wxCode().catch(() => '');
  if (epoch !== authEpoch) return;
  const inviterCode = String(uni.getStorageSync('mini_from_invite') || '') || undefined;
  const data: Record<string, string> = { phoneCode: phoneCode.trim() };
  if (code) data.code = code;
  if (inviterCode) data.inviterCode = inviterCode;
  const logged = await request<LoginResult>({
    url: '/auth/wx-phone-login',
    method: 'POST',
    data,
    auth: false,
    redirectOn401: false,
  });
  if (epoch !== authEpoch) return;
  if (!logged?.accessToken) throw new Error('登录响应缺少 accessToken');
  await enterWithToken(logged.accessToken, epoch);
  uni.removeStorageSync('mini_from_invite');
}

/** 会员端 ↔ 商家端切换：后端按手机号换发另一侧令牌。 */
export async function switchRole(mode: MiniRole): Promise<void> {
  const epoch = authEpoch;
  const res = await request<{ accessToken: string; role: MiniRole }>({
    url: '/mini/switch-mode',
    method: 'POST',
    data: { mode },
    redirectOn401: false,
  });
  if (epoch !== authEpoch) return;
  if (!res?.accessToken) throw new Error('切换身份失败：未返回新令牌');
  await enterWithToken(res.accessToken, epoch);
}
