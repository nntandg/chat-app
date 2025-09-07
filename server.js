const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const multer = require('multer');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// 创建上传目录
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// 配置文件上传
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 10 * 1024 * 1024 // 10MB限制
    },
    fileFilter: (req, file, cb) => {
        // 允许的文件类型
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|txt|zip|rar/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('不支持的文件类型'));
        }
    }
});

// 静态文件服务
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// 文件上传路由
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: '没有文件上传' });
    }
    
    res.json({
        success: true,
        filename: req.file.filename,
        originalname: req.file.originalname,
        size: req.file.size,
        url: `/uploads/${req.file.filename}`
    });
});

// 存储用户和房间信息
const users = new Map();
const rooms = new Map();
const userRooms = new Map(); // 用户所在的房间
const userLastMessage = new Map(); // 用户最后发消息时间（用于慢速模式）
const bannedUsers = new Set(); // 被封禁的用户

// 默认创建一些聊天室
rooms.set('general', {
  id: 'general',
  name: '大厅',
  users: new Set(),
  messages: [],
  admins: new Set(), // 管理员列表
  settings: {
    allowFileUpload: true,
    allowVoiceMessage: true,
    maxMessageLength: 1000,
    slowMode: 0 // 慢速模式，0表示关闭
  }
});

rooms.set('tech', {
  id: 'tech',
  name: '技术讨论',
  users: new Set(),
  messages: [],
  admins: new Set(),
  settings: {
    allowFileUpload: true,
    allowVoiceMessage: true,
    maxMessageLength: 1000,
    slowMode: 0
  }
});

rooms.set('random', {
  id: 'random',
  name: '随便聊聊',
  users: new Set(),
  messages: [],
  admins: new Set(),
  settings: {
    allowFileUpload: true,
    allowVoiceMessage: true,
    maxMessageLength: 500,
    slowMode: 5 // 5秒慢速模式
  }
});

// Socket.IO 连接处理
io.on('connection', (socket) => {
  console.log('用户连接:', socket.id);

  // 用户登录
  socket.on('user-login', (userData) => {
    const user = {
      id: socket.id,
      username: userData.username,
      avatar: userData.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.username}`,
      status: 'online',
      joinTime: new Date()
    };
    
    users.set(socket.id, user);
    
    // 默认加入大厅
    socket.join('general');
    rooms.get('general').users.add(socket.id);
    userRooms.set(socket.id, new Set(['general']));
    
    // 发送用户信息和房间列表
    socket.emit('login-success', {
      user: user,
      rooms: Array.from(rooms.values()).map(room => ({
        ...room,
        users: Array.from(room.users),
        userCount: room.users.size,
        messages: room.messages.slice(-50) // 只发送最近50条消息
      }))
    });
    
    // 通知其他用户有新用户加入
    socket.to('general').emit('user-joined', {
      user: user,
      roomId: 'general'
    });
    
    // 更新在线用户列表
    io.emit('users-update', Array.from(users.values()));
  });

  // 加入房间
  socket.on('join-room', (roomId) => {
    const user = users.get(socket.id);
    if (!user || !rooms.has(roomId)) return;

    socket.join(roomId);
    rooms.get(roomId).users.add(socket.id);
    
    if (!userRooms.has(socket.id)) {
      userRooms.set(socket.id, new Set());
    }
    userRooms.get(socket.id).add(roomId);

    // 发送房间历史消息
    const room = rooms.get(roomId);
    socket.emit('room-messages', {
      roomId: roomId,
      messages: room.messages.slice(-50)
    });

    // 通知房间内其他用户
    socket.to(roomId).emit('user-joined', {
      user: user,
      roomId: roomId
    });

    // 更新房间用户列表
    io.to(roomId).emit('room-users-update', {
      roomId: roomId,
      users: Array.from(room.users).map(userId => users.get(userId)).filter(Boolean)
    });
  });

  // 离开房间
  socket.on('leave-room', (roomId) => {
    const user = users.get(socket.id);
    if (!user || !rooms.has(roomId)) return;

    socket.leave(roomId);
    rooms.get(roomId).users.delete(socket.id);
    
    if (userRooms.has(socket.id)) {
      userRooms.get(socket.id).delete(roomId);
    }

    // 通知房间内其他用户
    socket.to(roomId).emit('user-left', {
      user: user,
      roomId: roomId
    });

    // 更新房间用户列表
    const room = rooms.get(roomId);
    io.to(roomId).emit('room-users-update', {
      roomId: roomId,
      users: Array.from(room.users).map(userId => users.get(userId)).filter(Boolean)
    });
  });

  // 发送消息
  socket.on('send-message', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    // 检查用户是否被封禁
    if (bannedUsers.has(socket.id)) {
      socket.emit('message-error', { error: '您已被封禁，无法发送消息' });
      return;
    }

    // 检查房间设置
    const room = rooms.get(data.roomId);
    if (!room) return;

    // 检查慢速模式
    if (room.settings.slowMode > 0) {
      const lastMessageTime = userLastMessage.get(socket.id);
      if (lastMessageTime) {
        const timeDiff = (new Date() - lastMessageTime) / 1000;
        if (timeDiff < room.settings.slowMode) {
          socket.emit('message-error', { 
            error: `慢速模式：还需等待 ${Math.ceil(room.settings.slowMode - timeDiff)} 秒` 
          });
          return;
        }
      }
    }

    // 检查消息长度
    if (data.content && data.content.length > room.settings.maxMessageLength) {
      socket.emit('message-error', { 
        error: `消息长度不能超过 ${room.settings.maxMessageLength} 字符` 
      });
      return;
    }

    // 检查文件上传权限
    if ((data.type === 'image' || data.type === 'file') && !room.settings.allowFileUpload) {
      socket.emit('message-error', { error: '此房间不允许上传文件' });
      return;
    }

    // 检查语音消息权限
    if (data.type === 'voice' && !room.settings.allowVoiceMessage) {
      socket.emit('message-error', { error: '此房间不允许发送语音消息' });
      return;
    }

    const message = {
      id: uuidv4(),
      userId: socket.id,
      username: user.username,
      avatar: user.avatar,
      content: data.content,
      type: data.type || 'text', // text, image, file, emoji, voice
      timestamp: new Date(),
      roomId: data.roomId,
      fileName: data.fileName || null,
      fileSize: data.fileSize || null,
      fileUrl: data.fileUrl || null,
      voiceDuration: data.voiceDuration || null
    };

    // 保存消息到房间
    room.messages.push(message);
    
    // 只保留最近1000条消息
    if (room.messages.length > 1000) {
      room.messages = room.messages.slice(-1000);
    }

    // 更新用户最后发消息时间
    userLastMessage.set(socket.id, new Date());

    // 发送消息到房间内所有用户
    io.to(data.roomId).emit('new-message', message);
  });

  // 撤回消息
  socket.on('recall-message', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const { messageId, roomId } = data;
    
    // 查找并标记消息为已撤回
    if (rooms.has(roomId)) {
      const room = rooms.get(roomId);
      const messageIndex = room.messages.findIndex(msg => msg.id === messageId && msg.userId === socket.id);
      
      if (messageIndex !== -1) {
        // 检查是否在2分钟内
        const message = room.messages[messageIndex];
        const timeDiff = new Date() - new Date(message.timestamp);
        
        if (timeDiff <= 2 * 60 * 1000) { // 2分钟内可以撤回
          room.messages[messageIndex].recalled = true;
          room.messages[messageIndex].recalledAt = new Date();
          
          // 通知所有用户消息被撤回
          io.to(roomId).emit('message-recalled', {
            messageId: messageId,
            userId: socket.id,
            username: user.username
          });
        } else {
          socket.emit('recall-failed', { error: '超过2分钟无法撤回消息' });
        }
      }
    }
  });

  // 搜索消息
  socket.on('search-messages', (data) => {
    const { query, roomId } = data;
    if (!rooms.has(roomId)) return;

    const room = rooms.get(roomId);
    const results = room.messages.filter(message => 
      !message.recalled && 
      message.content.toLowerCase().includes(query.toLowerCase())
    ).slice(-50); // 最多返回50条结果

    socket.emit('search-results', {
      query: query,
      results: results,
      roomId: roomId
    });
  });

  // 私聊消息
  socket.on('private-message', (data) => {
    const sender = users.get(socket.id);
    if (!sender) return;

    const message = {
      id: uuidv4(),
      senderId: socket.id,
      senderName: sender.username,
      senderAvatar: sender.avatar,
      receiverId: data.receiverId,
      content: data.content,
      type: data.type || 'text',
      timestamp: new Date()
    };

    // 发送给接收者
    socket.to(data.receiverId).emit('private-message', message);
    
    // 发送给发送者（确认消息）
    socket.emit('private-message-sent', message);
  });

  // 用户正在输入
  socket.on('typing', (data) => {
    socket.to(data.roomId).emit('user-typing', {
      userId: socket.id,
      username: users.get(socket.id)?.username,
      roomId: data.roomId
    });
  });

  // 用户停止输入
  socket.on('stop-typing', (data) => {
    socket.to(data.roomId).emit('user-stop-typing', {
      userId: socket.id,
      roomId: data.roomId
    });
  });

  // 管理员功能
  socket.on('admin-action', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const { action, roomId, targetUserId, reason } = data;
    const room = rooms.get(roomId);
    
    if (!room || !room.admins.has(socket.id)) {
      socket.emit('admin-error', { error: '您没有管理员权限' });
      return;
    }

    const targetUser = users.get(targetUserId);
    if (!targetUser) return;

    switch (action) {
      case 'kick':
        // 踢出用户
        socket.to(targetUserId).emit('kicked', { 
          roomId: roomId, 
          reason: reason || '被管理员踢出' 
        });
        
        // 从房间移除
        room.users.delete(targetUserId);
        if (userRooms.has(targetUserId)) {
          userRooms.get(targetUserId).delete(roomId);
        }
        
        // 通知房间内其他用户
        io.to(roomId).emit('user-kicked', {
          username: targetUser.username,
          reason: reason || '被管理员踢出'
        });
        break;

      case 'ban':
        // 封禁用户
        bannedUsers.add(targetUserId);
        socket.to(targetUserId).emit('banned', { 
          reason: reason || '被管理员封禁' 
        });
        
        // 通知房间
        io.to(roomId).emit('user-banned', {
          username: targetUser.username,
          reason: reason || '被管理员封禁'
        });
        break;

      case 'unban':
        // 解封用户
        bannedUsers.delete(targetUserId);
        socket.to(targetUserId).emit('unbanned', { 
          message: '您已被解封' 
        });
        break;

      case 'make-admin':
        // 设为管理员
        room.admins.add(targetUserId);
        socket.to(targetUserId).emit('promoted', { 
          roomId: roomId,
          message: '您已被设为管理员' 
        });
        
        io.to(roomId).emit('admin-promoted', {
          username: targetUser.username
        });
        break;

      case 'remove-admin':
        // 移除管理员
        room.admins.delete(targetUserId);
        socket.to(targetUserId).emit('demoted', { 
          roomId: roomId,
          message: '您的管理员权限已被移除' 
        });
        
        io.to(roomId).emit('admin-demoted', {
          username: targetUser.username
        });
        break;
    }
  });

  // 房间设置
  socket.on('update-room-settings', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const { roomId, settings } = data;
    const room = rooms.get(roomId);
    
    if (!room || !room.admins.has(socket.id)) {
      socket.emit('admin-error', { error: '您没有管理员权限' });
      return;
    }

    // 更新房间设置
    Object.assign(room.settings, settings);
    
    // 通知房间内所有用户设置已更新
    io.to(roomId).emit('room-settings-updated', {
      roomId: roomId,
      settings: room.settings
    });
  });

  // 创建新房间
  socket.on('create-room', (data) => {
    const user = users.get(socket.id);
    if (!user) return;

    const { name, description, isPrivate } = data;
    const roomId = uuidv4();
    
    const newRoom = {
      id: roomId,
      name: name,
      description: description || '',
      users: new Set([socket.id]),
      messages: [],
      admins: new Set([socket.id]), // 创建者自动成为管理员
      isPrivate: isPrivate || false,
      createdBy: socket.id,
      createdAt: new Date(),
      settings: {
        allowFileUpload: true,
        allowVoiceMessage: true,
        maxMessageLength: 1000,
        slowMode: 0
      }
    };

    rooms.set(roomId, newRoom);
    
    // 加入房间
    socket.join(roomId);
    if (!userRooms.has(socket.id)) {
      userRooms.set(socket.id, new Set());
    }
    userRooms.get(socket.id).add(roomId);

    // 通知用户房间创建成功
    socket.emit('room-created', {
      room: {
        ...newRoom,
        users: Array.from(newRoom.users),
        admins: Array.from(newRoom.admins),
        userCount: newRoom.users.size
      }
    });

    // 如果不是私有房间，通知所有用户
    if (!isPrivate) {
      socket.broadcast.emit('new-room-available', {
        id: roomId,
        name: name,
        description: description,
        userCount: 1
      });
    }
  });

  // 用户断开连接
  socket.on('disconnect', () => {
    console.log('用户断开连接:', socket.id);
    
    const user = users.get(socket.id);
    if (user) {
      // 从所有房间中移除用户
      if (userRooms.has(socket.id)) {
        userRooms.get(socket.id).forEach(roomId => {
          if (rooms.has(roomId)) {
            rooms.get(roomId).users.delete(socket.id);
            socket.to(roomId).emit('user-left', {
              user: user,
              roomId: roomId
            });
            
            // 更新房间用户列表
            const room = rooms.get(roomId);
            io.to(roomId).emit('room-users-update', {
              roomId: roomId,
              users: Array.from(room.users).map(userId => users.get(userId)).filter(Boolean)
            });
          }
        });
        userRooms.delete(socket.id);
      }
      
      users.delete(socket.id);
      
      // 更新在线用户列表
      io.emit('users-update', Array.from(users.values()));
    }
  });
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
  console.log(`聊天服务器运行在 ${HOST}:${PORT}`);
  console.log(`本地访问: http://localhost:${PORT}`);
  console.log(`网络访问: http://${HOST}:${PORT}`);
  console.log(`环境: ${process.env.NODE_ENV || 'development'}`);
});