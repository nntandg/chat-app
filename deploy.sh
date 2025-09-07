#!/bin/bash

# 聊天应用部署脚本
echo "🚀 开始部署聊天应用..."

# 检查是否安装了必要的工具
check_requirements() {
    echo "📋 检查系统要求..."
    
    if ! command -v node &> /dev/null; then
        echo "❌ Node.js 未安装，请先安装 Node.js 18+"
        exit 1
    fi
    
    if ! command -v npm &> /dev/null; then
        echo "❌ npm 未安装"
        exit 1
    fi
    
    echo "✅ 系统要求检查通过"
}

# 安装依赖
install_dependencies() {
    echo "📦 安装依赖包..."
    npm install --production
    
    if [ $? -eq 0 ]; then
        echo "✅ 依赖安装成功"
    else
        echo "❌ 依赖安装失败"
        exit 1
    fi
}

# 创建必要的目录
create_directories() {
    echo "📁 创建必要目录..."
    mkdir -p public/uploads
    mkdir -p logs
    echo "✅ 目录创建完成"
}

# 设置环境变量
setup_environment() {
    echo "⚙️ 设置环境变量..."
    
    if [ ! -f .env ]; then
        cat > .env << EOF
NODE_ENV=production
PORT=3000
# 添加其他环境变量
EOF
        echo "✅ 环境配置文件已创建"
    else
        echo "✅ 环境配置文件已存在"
    fi
}

# 安装 PM2（生产环境进程管理器）
install_pm2() {
    echo "🔧 安装 PM2..."
    
    if ! command -v pm2 &> /dev/null; then
        npm install -g pm2
        echo "✅ PM2 安装完成"
    else
        echo "✅ PM2 已安装"
    fi
}

# 启动应用
start_application() {
    echo "🚀 启动应用..."
    
    # 停止现有进程
    pm2 stop chat-app 2>/dev/null || true
    pm2 delete chat-app 2>/dev/null || true
    
    # 启动新进程
    pm2 start ecosystem.config.js --env production
    pm2 save
    pm2 startup
    
    echo "✅ 应用启动成功"
}

# 显示状态
show_status() {
    echo "📊 应用状态："
    pm2 status
    echo ""
    echo "🌐 应用已启动，访问地址："
    echo "   本地: http://localhost:3000"
    echo "   如果配置了域名: https://your-domain.com"
}

# 主函数
main() {
    check_requirements
    install_dependencies
    create_directories
    setup_environment
    install_pm2
    start_application
    show_status
    
    echo ""
    echo "🎉 部署完成！"
    echo "💡 提示："
    echo "   - 使用 'pm2 logs chat-app' 查看日志"
    echo "   - 使用 'pm2 restart chat-app' 重启应用"
    echo "   - 使用 'pm2 stop chat-app' 停止应用"
}

# 运行主函数
main