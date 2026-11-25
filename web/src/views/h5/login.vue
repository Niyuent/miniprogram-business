<template>
  <div class="h5-login">
    <van-nav-bar title="登录" />

    <div class="h5-login__form">
      <van-field
        v-model="phone"
        label="手机号"
        type="tel"
        placeholder="请输入 11 位手机号"
        maxlength="11"
        clearable
      />
      <van-field
        v-if="mode === 'register'"
        v-model="nickname"
        label="昵称"
        placeholder="选填"
        clearable
      />
      <van-button block type="primary" :loading="loading" @click="onSubmit">
        {{ mode === 'register' ? '注册并登录' : '登录' }}
      </van-button>
      <div class="h5-login__switch">
        <template v-if="mode === 'login'">
          没有账号？<a @click="mode = 'register'">注册</a>
        </template>
        <template v-else>
          已有账号？<a @click="mode = 'login'">登录</a>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { showFailToast, showSuccessToast } from 'vant';
import { h5Auth, h5http } from '@/utils/h5Request';
import type { H5User } from '@/api/h5';

const router = useRouter();
const mode = ref<'login' | 'register'>('login');
const phone = ref('');
const nickname = ref('');
const loading = ref(false);

interface PhoneAuthResult {
  accessToken: string;
  role: 'member' | 'merchant';
  user: H5User;
}

const PHONE_RE = /^1[3-9]\d{9}$/;

function checkPhone() {
  if (!PHONE_RE.test(phone.value.trim())) {
    showFailToast('请输入正确的 11 位手机号');
    return false;
  }
  return true;
}

/** H5 只接受 C 端（member）令牌：商家令牌不落盘、不跳转 */
function persist(res: PhoneAuthResult) {
  if (res.role !== 'member') {
    showFailToast('该手机号是商家账号，请在小程序商家端登录');
    return false;
  }
  h5Auth.set(res.accessToken, res.user);
  return true;
}

async function onLogin() {
  if (!checkPhone()) return;
  loading.value = true;
  try {
    const res = await h5http<PhoneAuthResult>({
      url: '/auth/phone-login',
      method: 'POST',
      data: { phone: phone.value.trim() },
    });
    if (!persist(res)) return;
    showSuccessToast('登录成功');
    router.replace('/h5/exchange');
  } catch (e) {
    showFailToast((e as Error).message || '登录失败');
  } finally {
    loading.value = false;
  }
}

async function onRegister() {
  if (!checkPhone()) return;
  loading.value = true;
  try {
    const res = await h5http<PhoneAuthResult>({
      url: '/auth/register',
      method: 'POST',
      data: {
        phone: phone.value.trim(),
        ...(nickname.value.trim() ? { nickname: nickname.value.trim() } : {}),
      },
    });
    if (!persist(res)) return;
    showSuccessToast('注册成功');
    router.replace('/h5/exchange');
  } catch (e) {
    showFailToast((e as Error).message || '注册失败');
  } finally {
    loading.value = false;
  }
}

function onSubmit() {
  return mode.value === 'login' ? onLogin() : onRegister();
}
</script>

<style scoped>
.h5-login {
  min-height: 100vh;
  background: #f5f6f8;
}
.h5-login__form {
  padding: 16px;
}
.h5-login__switch {
  margin-top: 16px;
  text-align: center;
  font-size: 13px;
  color: #64748b;
}
.h5-login__switch a {
  color: #1989fa;
}
</style>
