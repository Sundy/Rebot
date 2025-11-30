# Docker 部署指南

本文档介绍如何使用 Docker 部署火柴人乱斗（Rebot）游戏。

## 目录结构

```
Rebot/
├── docker-compose.yml          # Docker Compose 编排文件
├── server/
│   ├── Dockerfile             # 后端 Dockerfile
│   └── .dockerignore          # 后端 Docker 忽略文件
└── client/
    ├── Dockerfile             # 前端 Dockerfile
    ├── nginx.conf             # Nginx 配置文件
    └── .dockerignore          # 前端 Docker 忽略文件
```

## 快速开始

### 前置要求

- Docker 20.10+
- Docker Compose 2.0+

### 一键启动

在项目根目录运行：

```bash
docker-compose up -d
```

服务启动后：
- **前端**: http://localhost
- **后端**: http://localhost:3001

### 停止服务

```bash
docker-compose down
```

### 停止服务并删除数据

```bash
docker-compose down -v
```

## 详细配置

### 环境变量

创建 `.env` 文件在项目根目录（可选）：

```bash
# JWT 密钥
JWT_SECRET=your-secret-key-here

# Node 环境
NODE_ENV=production
```

如果不创建 `.env` 文件，将使用默认值 `supersecretkey`。

### 自定义端口

编辑 `docker-compose.yml` 中的端口映射：

```yaml
services:
  server:
    ports:
      - "3001:3001"  # 修改为 "你的端口:3001"

  client:
    ports:
      - "80:80"      # 修改为 "你的端口:80"
```

## Docker 命令

### 查看服务状态

```bash
docker-compose ps
```

### 查看日志

```bash
# 查看所有服务日志
docker-compose logs

# 查看特定服务日志
docker-compose logs server
docker-compose logs client

# 实时跟踪日志
docker-compose logs -f
```

### 重启服务

```bash
# 重启所有服务
docker-compose restart

# 重启特定服务
docker-compose restart server
docker-compose restart client
```

### 重新构建镜像

```bash
# 重新构建所有镜像
docker-compose build

# 重新构建特定服务
docker-compose build server
docker-compose build client

# 重新构建并启动
docker-compose up -d --build
```

### 进入容器

```bash
# 进入后端容器
docker-compose exec server sh

# 进入前端容器
docker-compose exec client sh
```

## 数据持久化

### 数据库文件

数据库文件 `game.db` 会自动持久化到主机的 `./server/game.db`。

备份数据库：
```bash
cp ./server/game.db ./server/game.db.backup
```

恢复数据库：
```bash
docker-compose down
cp ./server/game.db.backup ./server/game.db
docker-compose up -d
```

## 健康检查

服务包含自动健康检查：

- **后端**: 每 30 秒检查一次 `/api/health` 端点
- **前端**: 每 30 秒检查一次根路径

查看健康状态：
```bash
docker-compose ps
```

## 生产部署建议

### 1. 使用自定义 JWT 密钥

```bash
# 生成随机密钥
openssl rand -base64 32
```

将生成的密钥添加到 `.env` 文件：
```
JWT_SECRET=生成的密钥
```

### 2. 使用 HTTPS

建议在生产环境使用反向代理（如 Nginx、Caddy）配置 HTTPS：

```nginx
server {
    listen 443 ssl http2;
    server_name your-domain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://localhost:80;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 3. 资源限制

编辑 `docker-compose.yml` 添加资源限制：

```yaml
services:
  server:
    deploy:
      resources:
        limits:
          cpus: '1'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M

  client:
    deploy:
      resources:
        limits:
          cpus: '0.5'
          memory: 256M
        reservations:
          cpus: '0.25'
          memory: 128M
```

### 4. 日志管理

配置日志驱动和大小限制：

```yaml
services:
  server:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

### 5. 自动重启策略

已配置 `restart: unless-stopped`，确保服务在失败时自动重启。

## 故障排查

### 1. 端口冲突

如果端口已被占用，修改 `docker-compose.yml` 中的端口映射。

### 2. 构建失败

清理 Docker 缓存后重新构建：
```bash
docker-compose down
docker system prune -a
docker-compose build --no-cache
docker-compose up -d
```

### 3. 数据库权限问题

确保 `server/game.db` 文件有正确的权限：
```bash
chmod 666 ./server/game.db
```

### 4. 网络连接问题

检查容器之间的网络连接：
```bash
docker network inspect rebot_rebot-network
```

### 5. 查看详细日志

```bash
docker-compose logs -f --tail=100
```

## 开发模式

### 使用本地代码（热重载）

编辑 `docker-compose.yml`，在 server 服务中启用卷挂载：

```yaml
services:
  server:
    volumes:
      - ./server:/app
      - /app/node_modules
    command: npm run dev  # 使用 nodemon
```

## 清理与维护

### 清理未使用的镜像

```bash
docker image prune -a
```

### 清理未使用的卷

```bash
docker volume prune
```

### 完全清理 Docker 系统

```bash
docker system prune -a --volumes
```

## 监控

### 查看容器资源使用

```bash
docker stats
```

### 实时监控

```bash
docker-compose stats
```

## 更新部署

```bash
# 1. 拉取最新代码
git pull

# 2. 重新构建并启动
docker-compose up -d --build

# 3. 查看日志确认
docker-compose logs -f
```

## 支持

如遇问题，请查看：
1. 容器日志：`docker-compose logs`
2. 服务状态：`docker-compose ps`
3. 健康检查：检查 `HEALTH` 列的状态

---

**注意**: 首次启动可能需要几分钟来构建镜像和初始化数据库。
