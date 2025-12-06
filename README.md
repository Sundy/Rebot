# 火柴人乱斗（Rebot）

一个包含前后端的实时对战小游戏。后端基于 Node.js/Express/Socket.IO 与 SQLite，前端基于 React + Vite。

## 功能概览
- 账号系统：注册/登录，JWT 会话；默认皮肤自动发放（`server/auth.js:1`，`server/db.js:82`）
- 匹配机制：5 秒内未匹配到玩家则与人机对战（`server/game.js:245`）
- 战斗规则：攻击、防御、跳跃（冷却 4s；触发后无敌 1.5s，`server/game.js:134`-`140`）
- AI 行为：靠近玩家并每 1 秒发起一次攻击（`server/game.js:95`-`107`）
- 伤害与数值：
  - 玩家 vs 玩家：基础伤害 30，防御减伤 10（`server/game.js:192`-`194`）
  - 玩家 vs AI：基础伤害 5，防御减伤 2（`server/game.js:192`-`194`）
  - AI 伤害：按玩家等级 ×30 计算（`server/game.js:191`-`197`）
  - 攻击加成：每升一级 +8（`server/game.js:187`）
  - 攻击距离：基础 80，每升一级 +3（`server/game.js:169`-`171`）
  - 生命上限：基础 10000，每升一级 +80（`server/game.js:12`-`13`）
  - 移动速度：玩家基础 200，每升一级 +10（`server/game.js:123`）；AI 基础 150，每升一级 +10（`server/game.js:95`）
- 结算与奖励：
  - 胜利：+8 金币与 +40 经验（`server/game.js:351`-`359`）
  - 失败：固定 -2 金币（不低于 0）与 +20 经验（`server/game.js:375`-`389`）
  - 管理员加成：用户名为“管理员”胜利时额外 +10000 金币 与 +1000000 经验（`server/game.js:353`-`358`）
- 皮肤系统：商店购买（每个 50 金币）、选择皮肤，战斗展示颜色（`server/index.js:55`-`87`；`client/src/components/Lobby.tsx:107`-`135`）
- 对手显示：匹配到人机则显示“人机”，否则显示玩家 ID（`client/src/components/Game.tsx:33`-`38`，`client/src/components/Game.tsx:392`-`399`）
- 大厅展示：等级、经验、金币与升级加成预览（`client/src/components/Lobby.tsx:83`-`101`，`162`-`181`）

## 部署与启动

### 方式一：Docker 部署（推荐）

最简单的部署方式，无需手动配置环境。

#### 前置要求
- Docker 20.10+
- Docker Compose 2.0+

#### 快速开始

```bash
# 一键启动所有服务
docker-compose up -d

# 查看服务状态
docker-compose ps

# 查看日志
docker-compose logs -f
```

服务启动后：
- **前端**: http://localhost
- **后端**: http://localhost:3001

#### 常用命令

```bash
# 停止服务
docker-compose down

# 重启服务
docker-compose restart

# 重新构建并启动
docker-compose up -d --build

# 查看实时日志
docker-compose logs -f
```

#### 环境配置（可选）

创建 `.env` 文件自定义配置：
```bash
# 复制示例文件
cp .env.example .env

# 编辑配置
# JWT_SECRET=your-secret-key
```

**详细部署文档**: 请查看 [DEPLOY.md](./DEPLOY.md) 了解更多高级配置、故障排查和生产部署建议。

---

### 方式二：本地开发部署

适合开发调试，需要本地安装 Node.js 环境。

#### 环境要求
- Node.js 18+
- 目录结构：
  - `server/` 后端服务（Express/Socket.IO/SQLite）
  - `client/` 前端应用（React/Vite）

#### 后端（server）

安装依赖：
```bash
cd server
npm install
```

开发启动：
```bash
npm run dev
```
- 默认端口：`3001`（`server/index.js:137`）
- 首次启动会清理负金币为 0（`server/index.js:139`）

生产启动：
```bash
npm run start
```

数据库：自动创建 `server/game.db`，无需手动迁移（`server/db.js:4`，`server/db.js:6`-`26`）

环境变量：
- `JWT_SECRET`：可选，默认 `supersecretkey`（`server/auth.js:4`）

#### 前端（client）

安装依赖：
```bash
cd client
npm install
```

开发启动：
```bash
npm run dev
```
- 默认端口：`5173`（Vite 默认）

预览构建：
```bash
npm run build
npm run preview
```

接口地址：`client/src/api.ts` 默认指向 `http://localhost:3001`，如需调整请修改该文件（`client/src/api.ts:1`）

## 主要 API
- `POST /api/register` 注册（返回 `token` 与 `userId`）
- `POST /api/login` 登录（返回 `token` 与 `userId`）
- `GET /api/user/:id` 获取用户信息与皮肤列表
- `POST /api/buy-skin` 购买皮肤（50 金币）
- `POST /api/select-skin` 选择皮肤

## 使用指南
- 注册或登录后进入大厅，查看等级/经验/金币与皮肤
- 在商店购买或选择皮肤
- 点击“开始匹配”加入队列；5 秒内无人则进入人机对战
- 对局结束后自动返回大厅并显示结算信息

## 设计要点
- 升级规则：每 300 经验升一级（`server/db.js:63`-`67`）
- 事件与音效：服务器推送事件用于播放命中/防御/闪避音效（`client/src/components/Game.tsx:40`-`58`）
- 状态同步：30 FPS 广播游戏状态（`server/game.js:298`-`325`）
