<script setup lang="ts">
import { ref } from 'vue';
import NetworkBanner from '@/components/NetworkBanner.vue';
import { wxPhoneLoginAndRoute } from '@/services/auth';
import { submitMerchantApplication, type MerchantApplicationInput } from '@/services/application';
import { friendlyMessage } from '@/utils/errors';

type Mode = 'login' | 'register';

const PHONE_RE = /^1[3-9]\d{9}$/;
const status = ref('点击下方按钮，授权微信手机号即可登录');
const detail = ref('');
const busy = ref(false);
const submitted = ref(false);

const mode = ref<Mode>('login');

const phone = ref('');
const merchantName = ref('');
const contactName = ref('');
const licenseNo = ref('');
const city = ref('');
const address = ref('');

function switchMode(next: Mode) {
  mode.value = next;
  status.value = next === 'login' ? '点击下方按钮，授权微信手机号即可登录' : '填写资料提交商家入驻';
  detail.value = '';
  submitted.value = false;
}

function fail(error: unknown, fallback: string) {
  status.value = '没有成功';
  detail.value = friendlyMessage(error, fallback);
}

/** 微信手机号快速验证组件回调 */
async function onGetPhoneNumber(e: { detail?: { code?: string; errMsg?: string; errno?: number } }) {
  if (busy.value) return;
  const detailMsg = String(e?.detail?.errMsg || '');
  const errno = e?.detail?.errno;
  const phoneCode = String(e?.detail?.code || '').trim();
  const rawHint = [detailMsg, errno != null ? `errno=${errno}` : ''].filter(Boolean).join(' · ');

  if (!phoneCode) {
    if (/deny|cancel|拒绝|取消/i.test(detailMsg)) {
      status.value = '需要授权手机号才能登录';
      detail.value = '请再次点击按钮，并在弹窗中允许授权手机号';
      return;
    }
    // #ifdef MP-WEIXIN
    status.value = '没有拿到手机号授权';
    if (errno === 112 || /privacy agreement|not declared/i.test(detailMsg)) {
      detail.value =
        `隐私指引未声明「手机号」或未审核通过。公众平台 → 设置 → 服务内容声明 → 用户隐私保护指引，勾选收集手机号并写用途，等审核通过后再试。\n${rawHint}`;
    } else if (errno === 1400001 || /quota|上限/i.test(detailMsg)) {
      detail.value = `手机号验证次数已用完，请到公众平台「付费管理」购买资源包。\n${rawHint}`;
    } else if (/no permission/i.test(detailMsg)) {
      detail.value =
        `微信返回无权限。请确认：①开发者工具详情里 AppID 是 wxa74b6a8801b108b6；②该号已企业认证；③隐私指引已声明手机号且审核通过；④用真机预览（模拟器常失败）。\n${rawHint}`;
    } else {
      detail.value = rawHint || '请确认小程序已认证，并在真机上重试';
    }
    return;
    // #endif
    // #ifndef MP-WEIXIN
    // H5 / 非微信环境：走本地 mock，方便联调页面
    await runPhoneLogin('dev_mock_phone_13800138000');
    return;
    // #endif
  }

  await runPhoneLogin(phoneCode);
}

async function runPhoneLogin(phoneCode: string) {
  busy.value = true;
  status.value = '正在用微信手机号登录…';
  detail.value = '';
  try {
    await wxPhoneLoginAndRoute(phoneCode);
  } catch (error) {
    fail(error, '微信手机号登录没有成功');
  } finally {
    busy.value = false;
  }
}

async function doApplication() {
  if (busy.value) return;
  const value = phone.value.trim();
  if (!PHONE_RE.test(value)) {
    status.value = '手机号格式不正确';
    detail.value = '请输入 11 位手机号，例如 13800138000';
    return;
  }
  if (!merchantName.value.trim() || !contactName.value.trim() || !licenseNo.value.trim() || !city.value.trim()) {
    status.value = '资料还没填完';
    detail.value = '商家名称、联系人、营业执照号和所在城市都是必填项';
    return;
  }
  busy.value = true;
  status.value = '正在提交入驻申请…';
  detail.value = '';
  try {
    const payload: MerchantApplicationInput = {
      name: merchantName.value.trim(),
      contactName: contactName.value.trim(),
      contactPhone: value,
      licenseNo: licenseNo.value.trim(),
      city: city.value.trim(),
    };
    if (address.value.trim()) payload.address = address.value.trim();
    await submitMerchantApplication(payload);
    submitted.value = true;
    status.value = '申请已提交';
    detail.value = '';
  } catch (error) {
    fail(error, '入驻申请没有提交成功');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <view class="login">
    <network-banner />
    <view class="login__badge">Z</view>
    <view class="login__mark">省几个子儿</view>
    <view class="login__sub">经营助手 · 会员码 · 核销发积分</view>

    <view v-if="submitted" class="login__done">
      <view class="login__done-title">已收到你的入驻申请</view>
      <view class="login__done-text">平台审核通过后，用 {{ phone }} 绑定的商家账号即可进入商家端。</view>
      <view class="login__done-text">审核结果会写入站内信，请留意小程序消息。</view>
      <button class="login__btn" hover-class="press" @tap="submitted = false; switchMode('login')">返回登录</button>
    </view>

    <block v-else>
      <view class="login__tabs">
        <view class="login__tab" :class="mode === 'login' ? 'is-on' : ''" @tap="switchMode('login')">登录</view>
        <view class="login__tab" :class="mode === 'register' ? 'is-on' : ''" @tap="switchMode('register')">注册</view>
      </view>

      <view class="login__status">{{ status }}</view>
      <view v-if="detail" class="login__detail">{{ detail }}</view>

      <block v-if="mode === 'login'">
        <!-- #ifdef MP-WEIXIN -->
        <button
          class="login__btn login__btn--wx"
          hover-class="press"
          open-type="getPhoneNumber|agreePrivacyAuthorization"
          :loading="busy"
          :disabled="busy"
          @getphonenumber="onGetPhoneNumber"
          @agreeprivacyauthorization="() => {}"
        >
          {{ busy ? '登录中…' : '微信手机号一键登录' }}
        </button>
        <!-- #endif -->
        <!-- #ifndef MP-WEIXIN -->
        <button class="login__btn login__btn--wx" hover-class="press" :loading="busy" :disabled="busy" @tap="onGetPhoneNumber({})">
          {{ busy ? '登录中…' : '微信手机号一键登录' }}
        </button>
        <!-- #endif -->
        <view class="login__tip">将弹出微信授权，允许后自动登录或开通会员</view>
      </block>

      <block v-else>
        <view class="login__phone">
          <text class="login__phone-cc">+86</text>
          <input
            v-model="phone"
            class="login__phone-inp"
            type="number"
            maxlength="11"
            placeholder="联系人手机号"
            placeholder-class="login__ph"
            :disabled="busy"
          />
        </view>
        <input v-model="merchantName" class="login__field" maxlength="100" placeholder="商家名称" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="contactName" class="login__field" maxlength="50" placeholder="联系人姓名" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="licenseNo" class="login__field" maxlength="64" placeholder="营业执照号" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="city" class="login__field" maxlength="32" placeholder="所在城市" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="address" class="login__field" maxlength="255" placeholder="详细地址（选填）" placeholder-class="login__ph" :disabled="busy" />
        <view class="login__hint">提交后由平台审核；通过后可用该手机号切换到商家端。</view>
        <button class="login__btn" hover-class="press" :loading="busy" :disabled="busy" @tap="doApplication">
          {{ busy ? '请稍候…' : '提交入驻申请' }}
        </button>
        <view class="login__tip">会员请点上方登录，用微信手机号一键开通</view>
      </block>
    </block>
  </view>
</template>

<style scoped>
.login {
  position: relative;
  min-height: 100vh;
  padding: 140rpx 48rpx calc(64rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  overflow: hidden;
  background: linear-gradient(160deg, #04161d 0%, #062230 48%, #07262f 100%);
  display: flex;
  flex-direction: column;
}
.login::before {
  content: '';
  position: absolute;
  right: -200rpx;
  top: -180rpx;
  width: 620rpx;
  height: 620rpx;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(0, 214, 178, 0.28) 0%, rgba(0, 214, 178, 0) 70%);
}
.login::after {
  content: '';
  position: absolute;
  left: -220rpx;
  bottom: -260rpx;
  width: 560rpx;
  height: 560rpx;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(46, 144, 255, 0.24) 0%, rgba(46, 144, 255, 0) 70%);
}

.login__badge {
  position: relative;
  z-index: 2;
  width: 104rpx;
  height: 104rpx;
  border-radius: 30rpx;
  background: linear-gradient(135deg, #00d6b2, #19a7f8);
  color: #fff;
  font-size: 50rpx;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 24rpx 60rpx rgba(0, 214, 178, 0.35);
}
.login__mark {
  position: relative;
  z-index: 2;
  margin-top: 32rpx;
  font-size: 58rpx;
  font-weight: 800;
  letter-spacing: -1rpx;
  color: #fff;
}
.login__sub {
  position: relative;
  z-index: 2;
  margin-top: 14rpx;
  color: rgba(255, 255, 255, 0.5);
  font-size: 26rpx;
  letter-spacing: 1rpx;
}

.login__tabs {
  position: relative;
  z-index: 2;
  margin-top: 48rpx;
  padding: 8rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.1);
  border: 1rpx solid rgba(255, 255, 255, 0.14);
  display: flex;
  gap: 8rpx;
}
.login__tab {
  flex: 1;
  height: 84rpx;
  line-height: 84rpx;
  text-align: center;
  border-radius: 999rpx;
  font-size: 30rpx;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.62);
}
.login__tab.is-on {
  background: linear-gradient(135deg, #00d6b2, #19a7f8);
  color: #fff;
  font-weight: 800;
  box-shadow: 0 12rpx 28rpx rgba(0, 184, 160, 0.28);
}

.login__status {
  position: relative;
  z-index: 2;
  margin-top: 32rpx;
  font-size: 24rpx;
  color: rgba(255, 255, 255, 0.4);
}
.login__detail {
  position: relative;
  z-index: 2;
  margin-top: 10rpx;
  font-size: 22rpx;
  color: #ff9a9c;
  line-height: 1.6;
}

.login__phone {
  position: relative;
  z-index: 2;
  margin-top: 28rpx;
  display: flex;
  align-items: center;
  height: 100rpx;
  padding: 0 28rpx;
  border-radius: 24rpx;
  background: rgba(255, 255, 255, 0.08);
  border: 1rpx solid rgba(255, 255, 255, 0.16);
}
.login__phone-cc {
  flex-shrink: 0;
  margin-right: 18rpx;
  font-size: 28rpx;
  color: rgba(255, 255, 255, 0.75);
  font-variant-numeric: tabular-nums;
}
.login__phone-cc::after {
  content: '';
  display: inline-block;
  width: 1rpx;
  height: 32rpx;
  margin-left: 18rpx;
  vertical-align: middle;
  background: rgba(255, 255, 255, 0.18);
}
.login__phone-inp {
  flex: 1;
  min-width: 0;
  height: 100rpx;
  font-size: 32rpx;
  color: #fff;
  letter-spacing: 1rpx;
  font-variant-numeric: tabular-nums;
}
.login__ph { color: rgba(255, 255, 255, 0.32); font-size: 26rpx; }
.login__field {
  position: relative;
  z-index: 2;
  margin-top: 16rpx;
  height: 88rpx;
  padding: 0 28rpx;
  border-radius: 20rpx;
  background: rgba(255, 255, 255, 0.08);
  border: 1rpx solid rgba(255, 255, 255, 0.16);
  color: #fff;
  font-size: 27rpx;
}
.login__hint {
  position: relative;
  z-index: 2;
  margin-top: 14rpx;
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.4);
  line-height: 1.6;
}

.login__btn {
  position: relative;
  z-index: 2;
  margin-top: 28rpx;
  width: 100%;
  height: 96rpx;
  line-height: 96rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #00d6b2, #19a7f8);
  color: #fff;
  font-size: 30rpx;
  font-weight: 700;
  box-shadow: 0 20rpx 48rpx rgba(0, 184, 160, 0.3);
}
.login__btn--wx {
  background: linear-gradient(135deg, #07c160, #06ad56);
  box-shadow: 0 20rpx 48rpx rgba(7, 193, 96, 0.32);
}
.login__btn::after { border: none; }
.login__btn[disabled] { opacity: 0.6; box-shadow: none; }
.login__tip {
  position: relative;
  z-index: 2;
  margin-top: 18rpx;
  text-align: center;
  font-size: 20rpx;
  color: rgba(255, 255, 255, 0.34);
  line-height: 1.7;
}

.login__done {
  position: relative;
  z-index: 2;
  margin-top: 60rpx;
  padding: 40rpx 32rpx;
  border-radius: 28rpx;
  background: rgba(255, 255, 255, 0.08);
  border: 1rpx solid rgba(0, 214, 178, 0.3);
}
.login__done-title { color: #7ff0dd; font-size: 34rpx; font-weight: 700; }
.login__done-text { margin-top: 20rpx; color: rgba(255, 255, 255, 0.65); font-size: 24rpx; line-height: 1.7; }
</style>
