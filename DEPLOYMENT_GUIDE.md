# 聊天应用部署指南

## 🎯 部署方案选择

### 方案一：云服务器部署（推荐新手）
**适合：** 个人项目、小团队使用
**成本：** 低（$5-20/月）
**难度：** ⭐⭐

### 方案二：Docker 容器化部署
**适合：** 有一定技术基础的用户
**成本：** 中等
**难度：** ⭐⭐⭐

### 方案三：专业云平台部署
**适合：** 企业级应用
**成本：** 高
**难度：** ⭐⭐⭐⭐

---

## 📋 部署前准备

### 1. 购买服务器
推荐云服务商：
- **阿里云ECS**（国内用户）
- **腾讯云CVM**（国内用户）
- **DigitalOcean**（国外用户）
- **Vultr**（国外用户）
- **AWS EC2**（企业用户）

**最低配置要求：**
- CPU: 1核
- 内存: 1GB
- 存储: 20GB
- 带宽: 1Mbps

### 2. 购买域名（可选）
- 阿里云域名
- 腾讯云域名
- GoDaddy
- Namecheap

---

## 🚀 方案一：云服务器部署

### 步骤1：连接服务器
```bash
# 使用SSH连接服务器（替换为你的服务器IP）
ssh root@your-server-ip
```

### 步骤2：安装Node.js
```bash
# 更新系统
apt update && apt upgrade -y

# 安装Node.js 18
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
apt-get install -y nodejs

# 验证安装
node --version
npm --version
```

### 步骤3：上传代码
```bash
# 方法1：使用git（推荐）
git clone https://github.com/your-username/chat-app.git
cd chat-app

# 方法2：使用scp上传
# 在本地执行：
# scp -r ./chat-app root@your-server-ip:/root/
```

### 步骤4：部署应用
```bash
# 给部署脚本执行权限
chmod +x deploy.sh

# 运行部署脚本
./deploy.sh
```

### 步骤5：配置防火墙
```bash
# Ubuntu/Debian
ufw allow 22    # SSH
ufw allow 80    # HTTP
ufw allow 443   # HTTPS
ufw allow 3000  # 应用端口
ufw enable

# CentOS/RHEL
firewall-cmd --permanent --add-port=22/tcp
firewall-cmd --permanent --add-port=80/tcp
firewall-cmd --permanent --add-port=443/tcp
firewall-cmd --permanent --add-port=3000/tcp
firewall-cmd --reload
```

---

## 🐳 方案二：Docker部署

### 步骤1：安装Docker
```bash
# 安装Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh

# 安装Docker Compose
curl -L "https://github.com/docker/compose/releases/download/v2.20.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
chmod +x /usr/local/bin/docker-compose
```

### 步骤2：构建和运行
```bash
# 构建镜像
docker-compose build

# 启动服务
docker-compose up -d

# 查看状态
docker-compose ps
```

---

## 🌐 域名和SSL配置

### 步骤1：域名解析
在域名管理后台添加A记录：
```
类型: A
主机记录: @
记录值: your-server-ip
TTL: 600
```

### 步骤2：申请SSL证书
```bash
# 安装Certbot
apt install certbot python3-certbot-nginx

# 申请证书
certbot --nginx -d your-domain.com -d www.your-domain.com
```

### 步骤3：配置Nginx
```bash
# 安装Nginx
apt install nginx

# 复制配置文件
cp nginx.conf /etc/nginx/sites-available/chat-app
ln -s /etc/nginx/sites-available/chat-app /etc/nginx/sites-enabled/

# 测试配置
nginx -t

# 重启Nginx
systemctl restart nginx
```

---

## 📊 监控和维护

### 查看应用状态
```bash
# PM2状态
pm2 status

# 查看日志
pm2 logs chat-app

# 重启应用
pm2 restart chat-app
```

### 系统监控
```bash
# 查看系统资源
htop

# 查看磁盘使用
df -h

# 查看内存使用
free -h
```

---

## 🔧 常见问题解决

### 问题1：端口被占用
```bash
# 查看端口占用
netstat -tulpn | grep :3000

# 杀死进程
kill -9 PID
```

### 问题2：权限问题
```bash
# 修改文件权限
chmod -R 755 /path/to/chat-app
chown -R www-data:www-data /path/to/chat-app
```

### 问题3：内存不足
```bash
# 创建交换文件
fallocate -l 1G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

---

## 🎯 性能优化建议

### 1. 启用Gzip压缩
在nginx.conf中添加：
```nginx
gzip on;
gzip_types text/plain text/css application/json application/javascript;
```

### 2. 配置缓存
```nginx
location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg)$ {
    expires 1y;
    add_header Cache-Control "public, immutable";
}
```

### 3. 使用CDN
- 阿里云CDN
- 腾讯云CDN
- Cloudflare

---

## 📞 技术支持

如果遇到问题，可以：
1. 查看应用日志：`pm2 logs chat-app`
2. 查看系统日志：`journalctl -u nginx`
3. 检查网络连接：`netstat -tulpn`

---

## 🎉 部署完成检查清单

- [ ] 服务器正常运行
- [ ] 应用启动成功
- [ ] 域名解析正确
- [ ] SSL证书配置
- [ ] 防火墙设置
- [ ] 监控配置
- [ ] 备份策略

**恭喜！你的聊天应用已成功部署！** 🎊