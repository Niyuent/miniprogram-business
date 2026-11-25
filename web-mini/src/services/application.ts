import { request } from '@/utils/request';

/**
 * 商家入驻申请（公开接口）。
 *
 * 提交后在后台「入驻审核」里审批；通过后系统自动创建商家管理员账号，
 * 并把联系手机号绑定到该账号，后续用同一个手机号即可登录商家端。
 */
export interface MerchantApplicationInput {
  name: string;
  contactName: string;
  contactPhone: string;
  licenseNo: string;
  city: string;
  province?: string;
  district?: string;
  address?: string;
}

export interface MerchantApplicationResult {
  id: number;
  code: string;
  name: string;
  status: 'PENDING' | 'APPROVED' | 'SUSPENDED' | 'REJECTED';
}

export function submitMerchantApplication(data: MerchantApplicationInput) {
  return request<MerchantApplicationResult>({
    url: '/merchants/applications',
    method: 'POST',
    data,
    auth: false,
    redirectOn401: false,
  });
}
