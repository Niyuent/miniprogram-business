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

/** 手机号登录：会员与商家共用入口，未注册手机号由后端拒绝。 */
export async function phoneLoginAndRoute(phone: string): Promise<void> {
  const epoch = authEpoch;
  const logged = await request<LoginResult>({
    url: '/auth/phone-login',
    method: 'POST',
    data: { phone: phone.trim() },
    auth: false,
    redirectOn401: false,
  });
  if (epoch !== authEpoch) return;
  if (!logged?.accessToken) throw new Error('登录响应缺少 accessToken');
  await enterWithToken(logged.accessToken, epoch);
}

/** 会员自助注册：注册成功即签发会员令牌并进入会员端。 */
export async function registerAndRoute(phone: string, nickname?: string, inviterCode?: string): Promise<void> {
  const epoch = authEpoch;
  const data: Record<string, string> = { phone: phone.trim() };
  if (nickname?.trim()) data.nickname = nickname.trim();
  if (inviterCode?.trim()) data.inviterCode = inviterCode.trim();
  const logged = await request<LoginResult>({
    url: '/auth/register',
    method: 'POST',
    data,
    auth: false,
    redirectOn401: false,
  });
  if (epoch !== authEpoch) return;
  if (!logged?.accessToken) throw new Error('注册响应缺少 accessToken');
  await enterWithToken(logged.accessToken, epoch);
  // 归因是一次性的：注册成功后清掉，避免同设备换账号时把新人记到旧邀请人名下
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
