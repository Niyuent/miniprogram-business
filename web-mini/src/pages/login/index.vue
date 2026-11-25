<script setup lang="ts">
import { ref } from 'vue';
import NetworkBanner from '@/components/NetworkBanner.vue';
import { phoneLoginAndRoute, registerAndRoute } from '@/services/auth';
import { submitMerchantApplication, type MerchantApplicationInput } from '@/services/application';
import { friendlyMessage } from '@/utils/errors';

type Mode = 'login' | 'register';
type Identity = 'member' | 'merchant';

const PHONE_RE = /^1[3-9]\d{9}$/;
const status = ref('欢迎使用小Z 随身版');
const detail = ref('');
const busy = ref(false);
const submitted = ref(false);

const mode = ref<Mode>('login');
const identity = ref<Identity>('member');

const phone = ref('');
const nickname = ref('');
const merchantName = ref('');
const contactName = ref('');
const licenseNo = ref('');
const city = ref('');
const address = ref('');

function switchMode(next: Mode) {
  mode.value = next;
  status.value = next === 'login' ? '欢迎回来' : '新用户注册';
  detail.value = '';
}

function switchIdentity(next: Identity) {
  identity.value = next;
  detail.value = '';
}

function fail(error: unknown, fallback: string) {
  status.value = '没有成功';
  detail.value = friendlyMessage(error, fallback);
}

async function doLogin(value: string) {
  status.value = '正在登录…';
  detail.value = '';
  await phoneLoginAndRoute(value);
}

async function doRegister(value: string) {
  status.value = '正在创建账号…';
  detail.value = '';
  await registerAndRoute(value, nickname.value);
}

async function doApplication(value: string) {
  if (!merchantName.value.trim() || !contactName.value.trim() || !licenseNo.value.trim() || !city.value.trim()) {
    status.value = '资料还没填完';
    detail.value = '商家名称、联系人、营业执照号和所在城市都是必填项';
    return;
  }
  status.value = '正在提交入驻申请…';
  detail.value = '';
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
}

async function submit() {
  if (busy.value) return;
  const value = phone.value.trim();
  if (!PHONE_RE.test(value)) {
    status.value = '手机号格式不正确';
    detail.value = '请输入 11 位手机号，例如 13800138000';
    return;
  }
  busy.value = true;
  try {
    if (mode.value === 'login') await doLogin(value);
    else if (identity.value === 'member') await doRegister(value);
    else await doApplication(value);
  } catch (error) {
    fail(error, mode.value === 'register' && identity.value === 'merchant' ? '入驻申请没有提交成功' : '操作没有成功');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <view class="login">
    <network-banner />
    <view class="login__badge">Z</view>
    <view class="login__mark">小Z 随身版</view>
    <view class="login__sub">经营助手 · 会员码 · 核销发积分</view>

    <view v-if="submitted" class="login__done">
      <view class="login__done-title">已收到你的入驻申请</view>
      <view class="login__done-text">平台审核通过后，用 {{ phone }} 即可直接登录商家端。</view>
      <view class="login__done-text">审核结果会写入站内信，请留意小程序消息。</view>
      <button class="login__member" hover-class="press" @tap="submitted = false; switchMode('login')">返回登录</button>
    </view>

    <block v-else>
      <view class="login__tabs">
        <view class="login__tab" :class="mode === 'login' ? 'is-on' : ''" @tap="switchMode('login')">登录</view>
        <view class="login__tab" :class="mode === 'register' ? 'is-on' : ''" @tap="switchMode('register')">注册</view>
      </view>

      <view v-if="mode === 'register'" class="login__identity">
        <view class="login__id" :class="identity === 'member' ? 'is-on' : ''" @tap="switchIdentity('member')">
          会员注册
        </view>
        <view class="login__id" :class="identity === 'merchant' ? 'is-on' : ''" @tap="switchIdentity('merchant')">
          商家入驻
        </view>
      </view>

      <view class="login__status">{{ status }}</view>
      <view v-if="detail" class="login__detail">{{ detail }}</view>

      <view class="login__phone">
        <text class="login__phone-cc">+86</text>
        <input
          v-model="phone"
          class="login__phone-inp"
          type="number"
          maxlength="11"
          placeholder="请输入手机号"
          placeholder-class="login__ph"
          :disabled="busy"
          @confirm="submit"
        />
      </view>

      <input
        v-if="mode === 'register' && identity === 'member'"
        v-model="nickname"
        class="login__field"
        maxlength="50"
        placeholder="昵称（选填，默认取手机号后四位）"
        placeholder-class="login__ph"
        :disabled="busy"
      />

      <block v-if="mode === 'register' && identity === 'merchant'">
        <input v-model="merchantName" class="login__field" maxlength="100" placeholder="商家名称" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="contactName" class="login__field" maxlength="50" placeholder="联系人姓名" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="licenseNo" class="login__field" maxlength="64" placeholder="营业执照号" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="city" class="login__field" maxlength="32" placeholder="所在城市" placeholder-class="login__ph" :disabled="busy" />
        <input v-model="address" class="login__field" maxlength="255" placeholder="详细地址（选填）" placeholder-class="login__ph" :disabled="busy" />
        <view class="login__hint">手机号即商家端登录账号；审核通过后即可登录，同一手机号每小时最多提交 3 次申请。</view>
      </block>

      <button class="login__member" hover-class="press" :loading="busy" :disabled="busy" @tap="submit">
        {{ busy ? '请稍候…' : mode === 'login' ? '登录' : identity === 'member' ? '注册并进入' : '提交入驻申请' }}
      </button>
      <view class="login__tip">
        {{ mode === 'login' ? '还没有账号？点上方「注册」即可开通会员或申请商家入驻' : '已有账号？点上方「登录」返回' }}
      </view>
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
  padding: 6rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.08);
  display: flex;
}
.login__tab {
  flex: 1;
  height: 72rpx;
  line-height: 72rpx;
  text-align: center;
  border-radius: 999rpx;
  font-size: 28rpx;
  color: rgba(255, 255, 255, 0.6);
}
.login__tab.is-on {
  background: linear-gradient(135deg, #00d6b2, #19a7f8);
  color: #fff;
  font-weight: 700;
}
.login__identity {
  position: relative;
  z-index: 2;
  margin-top: 22rpx;
  display: flex;
  gap: 16rpx;
}
.login__id {
  flex: 1;
  height: 72rpx;
  line-height: 72rpx;
  text-align: center;
  border-radius: 20rpx;
  border: 1rpx solid rgba(255, 255, 255, 0.16);
  color: rgba(255, 255, 255, 0.62);
  font-size: 25rpx;
}
.login__id.is-on {
  border-color: rgba(0, 214, 178, 0.6);
  background: rgba(0, 214, 178, 0.12);
  color: #7ff0dd;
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

.login__member {
  position: relative;
  z-index: 2;
  margin-top: 28rpx;
  height: 96rpx;
  line-height: 96rpx;
  border-radius: 999rpx;
  background: linear-gradient(135deg, #00d6b2, #19a7f8);
  color: #fff;
  font-size: 30rpx;
  font-weight: 700;
  box-shadow: 0 20rpx 48rpx rgba(0, 184, 160, 0.3);
}
.login__member::after { border: none; }
.login__member[disabled] { opacity: 0.6; box-shadow: none; }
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
