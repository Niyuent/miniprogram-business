# 商盟系统 · 代金券积分平台

单仓三件套（npm workspaces）：

| 目录 | 技术栈 | 作用 |
|---|---|---|
| `server/` | NestJS + Prisma + MySQL | 业务后端，提供 `/api/v1` 与 Swagger |
| `web/` | Vue3 + Vite + Element Plus | 管理后台、入驻审核、H5 积分兑换 |
| `web-mini/` | uni-app + Vue3 | 微信小程序：会员端 + 商家端 |

会员与商家共用一个手机号入口，登录页可直接注册会员或提交商家入驻。

## 文档

| 文档 | 内容 |
|---|---|
| [docs/01-技术方案.md](docs/01-技术方案.md) | 技术栈、目录结构、后端硬约束 |
| [docs/02-数据库设计.md](docs/02-数据库设计.md) | 模型字段与关系、Prisma enum |
| [docs/03-API接口.md](docs/03-API接口.md) | 接口清单与权限码 |
| [docs/04-业务规则与验收用例.md](docs/04-业务规则与验收用例.md) | 业务硬约束 H1–H7、H9 与错误码 |
| [docs/05-部署手册.md](docs/05-部署手册.md) | Docker 镜像、compose 编排、备份恢复 |
| [docs/08-快速启动指南.md](docs/08-快速启动指南.md) | 从零启动、注册与审核流程 |
| [docs/09-S8支付资质材料清单.md](docs/09-S8支付资质材料清单.md) | 微信支付商户进件材料（资质未齐前不开发） |

> 权限、数据隔离与业务规则一律在后端 Guard / Service 落地，前端隐藏菜单仅是体验优化。

## 一键启动（Docker）

```bash
cp .env.example .env
# 建议先指定初始管理员口令，不填则 seed 临时生成并只打印一次
# echo 'BOOTSTRAP_ADMIN_PASSWORD=你的强密码' >> .env
docker compose up -d --build                       # mysql → server → gateway
docker compose exec -T server npm run prisma:seed  # 最小初始化：平台主体 + 角色权限 + 管理员
```

| 入口 | 地址 |
|---|---|
| 管理后台 | http://localhost |
| 健康检查 | http://localhost/api/v1/health |
| Swagger | http://localhost/api/docs |

后端容器启动会自动执行 `prisma migrate deploy`；seed 只写运行必需的骨架数据，**不写入任何演示业务数据**，可重复执行。

## 本地开发

```bash
npm install
cp server/.env.example server/.env
cp web/.env.example web/.env.development.local
npm run prisma:generate
npm run prisma:migrate
BOOTSTRAP_ADMIN_PASSWORD='你的强密码' npm run prisma:seed
npm run dev:server      # :3000
npm run dev:web         # :5173
```

初始管理员口令由 `BOOTSTRAP_ADMIN_PASSWORD` 指定；未指定时 seed 会随机生成 24 位十六进制口令并打印一次。`admin` 账号已存在时 seed 不会覆盖密码，需要重置时用 `BOOTSTRAP_ADMIN_FORCE=1 npm run prisma:seed`。

## 注册与入驻

1. 小程序登录页 → 「注册」：
   - **会员注册**：手机号 + 昵称（选填），注册成功直接进入会员端。
   - **商家入驻**：手机号 + 商家名称 + 联系人 + 营业执照号 + 城市，提交后进入待审核。
2. 管理后台 → 「入驻审核」审批。通过后系统自动创建商家管理员账号，并把联系手机号绑定到该账号。
3. 用这个手机号在小程序登录，即可进入商家端查看所属联盟、发分、发券与清分结算。

登录与注册严格分离：未注册的手机号直接登录会返回「请先注册」，不会隐式建号。

## 小程序

```bash
cd web-mini && npm install
npm run dev:mp-weixin    # 开发包，导入 dist/dev/mp-weixin
npm run build:mp-weixin  # 发布包，导入 dist/build/mp-weixin
```

`project.config.json` 的 `miniprogramRoot` 默认指向 `dist/dev/mp-weixin/`，导入发布包时改成 `dist/build/mp-weixin/`。`manifest.json` 的 appid 换成自己的；真机需在微信后台配置 request / socket 合法域名。

## 上线前必做

- 短信验证码尚未接入：当前手机号登录与注册是「知道手机号即可登录」，公网开放前必须补验证码。
- 微信登录需配置 `WX_APPID` / `WX_SECRET`；未配置时 `/auth/user-login` 明确报错，不影响手机号登录。
- `.env.example` 里的口令均为本地开发默认值，公网部署前全部换掉。
- 发券、核销、清分等资金相关操作先在小范围验证，再开放给商家。
