/**
 * 最小初始化（Seed）
 *
 * 只创建系统能启动、能登录、能审核入驻的骨架数据：
 *   1. 平台主体商家（入驻申请需要挂靠主体）
 *   2. 权限字典与五类角色（平台 / 主体 / 附属 / 店员）
 *   3. 一个平台管理员账号（口令由环境变量提供，未提供则随机生成并只打印一次）
 *
 * 不写入任何演示会员、演示门店、演示券、订单、积分流水或对账账单。
 * 本脚本是幂等的：重复执行不会删除或覆盖已有业务数据；
 * 已存在的管理员账号默认不会被改密码，除非显式设置 BOOTSTRAP_ADMIN_FORCE=1。
 */
import {
  AdminUserType,
  AllianceRole,
  MerchantStatus,
  MerchantType,
  PrismaClient,
  RoleScope,
  UserStatus,
} from '@prisma/client';
import { hashSync } from 'bcryptjs';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

/** 权限码固定不随顺序变化；主键由数据库自增，业务代码一律按 code 引用。 */
const permissionDefs: Array<[string, string, string]> = [
  ['dashboard:view', '查看工作台', 'dashboard'],
  ['merchant:view', '查看商家', 'merchant'],
  ['merchant:audit', '入驻审核', 'merchant'],
  ['merchant:manage', '商家管理', 'merchant'],
  ['store:view', '查看门店', 'store'],
  ['store:manage', '门店管理', 'store'],
  ['store:change-request', '门店变更申请', 'store'],
  ['authorization:view', '查看授权', 'authorization'],
  ['authorization:manage', '授权管理', 'authorization'],
  ['coupon:create', '创建代金券', 'coupon'],
  ['coupon:edit', '编辑代金券', 'coupon'],
  ['coupon:publish', '上架/下架', 'coupon'],
  ['coupon:issue-main', '发放主体商家代金券', 'coupon'],
  ['coupon:view', '查看代金券', 'coupon'],
  ['coupon:code:generate', '预生成券码', 'coupon'],
  ['coupon:issue', '发放自有券', 'coupon'],
  ['redemption:verify', '核销校验 / 执行', 'redemption'],
  ['coupon:instance:view', '查看券实例', 'coupon'],
  ['coupon:instance:freeze', '冻结 / 解冻券实例', 'coupon'],
  ['redemption:create', '核销代金券', 'redemption'],
  ['redemption:view', '查看核销', 'redemption'],
  ['redemption:reverse', '核销冲正', 'redemption'],
  ['point:rule:edit', '积分规则配置', 'point'],
  ['point:adjust', '积分人工调整', 'point'],
  ['point:view', '查看积分流水', 'point'],
  ['order:view', '查看订单', 'order'],
  ['order:handle', '异常订单处理', 'order'],
  ['purchase:manage', '采购记录管理', 'settlement'],
  ['settlement:view', '查看对账', 'settlement'],
  ['settlement:confirm', '确认对账', 'settlement'],
  ['report:view', '查看报表', 'report'],
  ['report:export', '导出报表', 'report'],
  ['user:view', '查看用户', 'user'],
  ['notification:manage', '发布通知', 'notification'],
  ['notification:view', '查看通知', 'notification'],
  ['audit:view', '查看操作日志', 'system'],
  ['point:earn', '消费录单送积分', 'point'],
  ['point:rule:view', '查看积分规则', 'point'],
  ['point:exchange', '积分兑换代金券', 'point'],
  ['point:exchange:view', '查看兑换记录', 'point'],
  ['point:expire:trigger', '积分过期清零', 'point'],
  ['order:mark-abnormal', '标记异常订单', 'order'],
  ['purchase:create', '新增采购记录', 'settlement'],
  ['purchase:view', '查看采购记录', 'settlement'],
  ['purchase:settle', '采购记录结算', 'settlement'],
  ['settlement:generate', '生成对账单', 'settlement'],
  ['user:edit', '编辑用户', 'user'],
  ['store:change:submit', '提交门店变更申请', 'store'],
  ['store:change:review', '审核门店变更申请', 'store'],
  ['notification:send', '发布站内信', 'notification'],
  ['ai:report:run', '生成经营日报', 'ai'],
  ['ai:chat', '经营问数对话', 'ai'],
  ['subscription:view', '查看计费与档位', 'subscription'],
  ['subscription:submit', '提交充值申请', 'subscription'],
  ['subscription:confirm', '确认收款', 'subscription'],
  ['subscription:cancel', '驳回充值申请', 'subscription'],
];

const subPerms = [
  'dashboard:view',
  'store:view',
  'store:change-request',
  'store:change:submit',
  'coupon:view',
  'point:earn',
  'point:view',
  'point:rule:view',
  'point:exchange',
  'point:exchange:view',
  'coupon:instance:view',
  'redemption:create',
  'redemption:view',
  'order:view',
  'order:mark-abnormal',
  'purchase:create',
  'purchase:view',
  'settlement:view',
  'settlement:confirm',
  'notification:view',
  'user:view',
  'report:view',
  'report:export',
  'ai:chat',
  'subscription:view',
  'subscription:submit',
];

const roleDefs: Array<[string, string, string, RoleScope, string[]]> = [
  ['PLATFORM_ADMIN', '平台管理员', '平台运营方', RoleScope.PLATFORM, permissionDefs.map(([code]) => code)],
  ['MAIN_ADMIN', '主体商家管理员', '主体商家', RoleScope.MERCHANT, permissionDefs.map(([code]) => code)],
  [
    'SUB_ADMIN',
    '附属商家管理员',
    '附属商家',
    RoleScope.MERCHANT,
    [...subPerms, 'coupon:issue-main', 'coupon:instance:freeze', 'redemption:verify', 'redemption:reverse'],
  ],
  ['SUB_ADMIN_BASIC', '附属商家（未授权）', '附属商家', RoleScope.MERCHANT, subPerms],
  [
    'STORE_CLERK',
    '门店店员',
    '门店',
    RoleScope.STORE,
    [
      'dashboard:view',
      'redemption:create',
      'redemption:view',
      'order:view',
      'point:earn',
      'point:exchange',
      'point:exchange:view',
      'report:view',
      'user:view',
      'notification:view',
    ],
  ],
];

async function main() {
  console.log('→ 初始化平台主体商家 ...');
  const platform = await prisma.merchant.upsert({
    where: { code: 'PLATFORM' },
    create: {
      code: 'PLATFORM',
      name: '平台运营中心',
      type: MerchantType.MAIN,
      status: MerchantStatus.APPROVED,
    },
    update: { status: MerchantStatus.APPROVED },
  });

  // 默认联盟（id=1）：积分账户、积分流水、券模板都按联盟隔离且代码多处默认取 1，
  // 没有它注册会直接外键失败；平台主体作为盟主加入。
  const alliance = await prisma.alliance.upsert({
    where: { id: 1 },
    create: { id: 1, name: '默认联盟', mainMerchantId: platform.id },
    update: { name: '默认联盟' },
  });
  await prisma.merchantAlliance.upsert({
    where: { merchantId_allianceId: { merchantId: platform.id, allianceId: alliance.id } },
    create: { merchantId: platform.id, allianceId: alliance.id, role: AllianceRole.MAIN },
    update: {},
  });

  console.log(`→ 初始化权限字典（${permissionDefs.length} 项）与角色 ...`);
  await prisma.permission.createMany({
    data: permissionDefs.map(([code, name, group]) => ({ code, name, group })),
    skipDuplicates: true,
  });
  const permissionRows = await prisma.permission.findMany({
    where: { code: { in: permissionDefs.map(([code]) => code) } },
    select: { id: true, code: true },
  });
  const permissionIds = new Map(permissionRows.map((row) => [row.code, row.id]));

  await prisma.role.createMany({
    data: roleDefs.map(([code, name, description, scope]) => ({ code, name, description, scope })),
    skipDuplicates: true,
  });
  const roleRows = await prisma.role.findMany({
    where: { code: { in: roleDefs.map(([code]) => code) } },
    select: { id: true, code: true },
  });
  const roleIds = new Map(roleRows.map((row) => [row.code, row.id]));

  const grants = roleDefs.flatMap(([code, , , , perms]) => {
    const roleId = roleIds.get(code);
    if (!roleId) throw new Error(`角色 ${code} 未创建成功`);
    return perms
      .map((permCode) => {
        const permissionId = permissionIds.get(permCode);
        return permissionId ? { roleId, permissionId } : null;
      })
      .filter((row): row is { roleId: number; permissionId: number } => row !== null);
  });
  await prisma.rolePermission.createMany({ data: grants, skipDuplicates: true });

  console.log('→ 初始化平台管理员账号 ...');
  const username = (process.env.BOOTSTRAP_ADMIN_USERNAME || 'admin').trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || randomBytes(12).toString('hex');
  const force = process.env.BOOTSTRAP_ADMIN_FORCE === '1';
  const existing = await prisma.adminUser.findUnique({ where: { username } });

  let adminId: number;
  if (existing && !force) {
    adminId = existing.id;
    console.log(`   管理员 ${username} 已存在，跳过（不覆盖现有密码）`);
  } else {
    const data = {
      passwordHash: hashSync(password, 10),
      realName: '平台管理员',
      userType: AdminUserType.PLATFORM,
      merchantId: platform.id,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    };
    const admin = existing
      ? await prisma.adminUser.update({ where: { id: existing.id }, data })
      : await prisma.adminUser.create({ data: { username, ...data } });
    adminId = admin.id;
    console.log(`   管理员：${username} / ${password}`);
    console.log('   这是本次生成的初始口令，系统不再展示，请立即保存。');
  }

  const platformRoleId = roleIds.get('PLATFORM_ADMIN');
  if (!platformRoleId) throw new Error('角色 PLATFORM_ADMIN 未创建成功');
  await prisma.adminUserRole.upsert({
    where: { adminUserId_roleId: { adminUserId: adminId, roleId: platformRoleId } },
    create: { adminUserId: adminId, roleId: platformRoleId },
    update: {},
  });

  console.log('最小初始化完成：平台主体、角色权限、平台管理员已就绪；没有写入任何演示业务数据。');
  if (existing && !force) {
    console.log('如需重置管理员密码：BOOTSTRAP_ADMIN_FORCE=1 npm run prisma:seed');
  }
}

void main()
  .catch((error) => {
    console.error('初始化失败：', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
