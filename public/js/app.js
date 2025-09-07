// 全局变量
let socket;
let currentUser = null;
let currentRoom = null;
let rooms = new Map();
let users = new Map();
let privateChats = new Map();
let typingTimer;
let isTyping = false;
let isRecording = false;
let mediaRecorder;
let audioChunks = [];
let recordingStartTime;
let recordingTimer;
let notificationsEnabled = false;
let isDarkMode = false;
let currentUserRole = 'user'; // user, admin
let roomSettings = {};

// DOM 元素
const loginContainer = document.getElementById('login-container');
const chatContainer = document.getElementById('chat-container');
const loginForm = document.getElementById('login-form');
const usernameInput = document.getElementById('username');
const userAvatar = document.getElementById('user-avatar');
const userName = document.getElementById('user-name');
const roomsList = document.getElementById('rooms-list');
const usersList = document.getElementById('users-list');
const onlineCount = document.getElementById('online-count');
const messagesContainer = document.getElementById('messages-container');
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const currentRoomName = document.getElementById('current-room-name');
const roomUserCount = document.getElementById('room-user-count');
const typingIndicator = document.getElementById('typing-indicator');
const typingUsers = document.getElementById('typing-users');
const rightPanel = document.getElementById('right-panel');
const panelTitle = document.getElementById('panel-title');
const panelContent = document.getElementById('panel-content');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const emojiBtn = document.getElementById('emoji-btn');
const imageBtn = document.getElementById('image-btn');
const fileBtn = document.getElementById('file-btn');
const fileInput = document.getElementById('file-input');
const emojiPicker = document.getElementById('emoji-picker');
const voiceBtn = document.getElementById('voice-btn');
const voiceRecorder = document.getElementById('voice-recorder');
const recordingTime = document.getElementById('recording-time');
const cancelRecording = document.getElementById('cancel-recording');
const stopRecording = document.getElementById('stop-recording');
const themeToggle = document.getElementById('theme-toggle');
const notificationToggle = document.getElementById('notification-toggle');
const adminPanelBtn = document.getElementById('admin-panel-btn');
const roomSettingsBtn = document.getElementById('room-settings-btn');

// 初始化
document.addEventListener('DOMContentLoaded', () => {
    initializeEventListeners();
    initializeSettings();
});

// 事件监听器
function initializeEventListeners() {
    // 登录表单
    loginForm.addEventListener('submit', handleLogin);
    
    // 消息发送
    sendBtn.addEventListener('click', sendMessage);
    messageInput.addEventListener('keypress', handleMessageKeyPress);
    messageInput.addEventListener('input', handleTyping);
    
    // 其他按钮
    document.getElementById('logout-btn').addEventListener('click', logout);
    document.getElementById('room-users-btn').addEventListener('click', showRoomUsers);
    document.getElementById('close-panel-btn').addEventListener('click', closeRightPanel);
    
    // 新功能按钮
    searchBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keypress', handleSearchKeyPress);
    emojiBtn.addEventListener('click', toggleEmojiPicker);
    imageBtn.addEventListener('click', () => {
        fileInput.accept = 'image/*';
        fileInput.click();
    });
    fileBtn.addEventListener('click', () => {
        fileInput.accept = '.pdf,.doc,.docx,.txt,.zip,.rar';
        fileInput.click();
    });
    fileInput.addEventListener('change', handleFileUpload);
    voiceBtn.addEventListener('click', startVoiceRecording);
    cancelRecording.addEventListener('click', cancelVoiceRecording);
    stopRecording.addEventListener('click', stopVoiceRecording);
    
    // 主题和通知
    themeToggle.addEventListener('click', toggleTheme);
    notificationToggle.addEventListener('click', toggleNotifications);
    
    // 管理员功能
    adminPanelBtn.addEventListener('click', () => openModal('admin-modal'));
    roomSettingsBtn.addEventListener('click', () => openModal('admin-modal'));
    
    // 创建房间表单
    document.getElementById('create-room-form').addEventListener('submit', handleCreateRoom);
    
    // 管理员面板标签切换
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            switchTab(e.target.dataset.tab);
        });
    });
    
    // 保存房间设置
    document.getElementById('save-room-settings').addEventListener('click', saveRoomSettings);
    
    // 通知权限
    document.getElementById('enable-notifications').addEventListener('click', enableNotifications);
    document.getElementById('dismiss-notifications').addEventListener('click', dismissNotifications);
    
    // 表情选择
    document.querySelectorAll('.emoji-item').forEach(emoji => {
        emoji.addEventListener('click', () => {
            insertEmoji(emoji.textContent);
        });
    });
    
    // 点击外部关闭表情选择器
    document.addEventListener('click', (e) => {
        if (!emojiPicker.contains(e.target) && !emojiBtn.contains(e.target)) {
            emojiPicker.style.display = 'none';
        }
    });
    
    // 阻止表单默认提交
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });
}

// 登录处理
function handleLogin(e) {
    e.preventDefault();
    const username = usernameInput.value.trim();
    
    if (!username) {
        alert('请输入用户名');
        return;
    }
    
    // 连接到服务器
    socket = io();
    
    // 发送登录信息
    socket.emit('user-login', {
        username: username
    });
    
    // 设置Socket事件监听
    setupSocketListeners();
}

// Socket事件监听
function setupSocketListeners() {
    // 登录成功
    socket.on('login-success', (data) => {
        currentUser = data.user;
        
        // 更新UI
        userAvatar.src = currentUser.avatar;
        userName.textContent = currentUser.username;
        
        // 初始化房间
        data.rooms.forEach(room => {
            rooms.set(room.id, room);
        });
        
        updateRoomsList();
        
        // 显示聊天界面
        loginContainer.style.display = 'none';
        chatContainer.style.display = 'flex';
        
        // 默认进入大厅
        joinRoom('general');
    });
    
    // 用户列表更新
    socket.on('users-update', (usersList) => {
        users.clear();
        usersList.forEach(user => {
            users.set(user.id, user);
        });
        updateUsersList();
    });
    
    // 新消息
    socket.on('new-message', (message) => {
        if (message.roomId === currentRoom) {
            displayMessage(message);
        }
        
        // 更新房间最后消息
        if (rooms.has(message.roomId)) {
            const room = rooms.get(message.roomId);
            room.lastMessage = message;
            updateRoomsList();
        }
    });
    
    // 房间消息历史
    socket.on('room-messages', (data) => {
        if (data.roomId === currentRoom) {
            messagesContainer.innerHTML = '';
            data.messages.forEach(message => {
                displayMessage(message);
            });
            scrollToBottom();
        }
    });
    
    // 用户加入房间
    socket.on('user-joined', (data) => {
        if (data.roomId === currentRoom) {
            displaySystemMessage(`${data.user.username} 加入了聊天室`);
        }
    });
    
    // 用户离开房间
    socket.on('user-left', (data) => {
        if (data.roomId === currentRoom) {
            displaySystemMessage(`${data.user.username} 离开了聊天室`);
        }
    });
    
    // 房间用户列表更新
    socket.on('room-users-update', (data) => {
        if (data.roomId === currentRoom) {
            updateRoomUserCount(data.users.length);
        }
    });
    
    // 用户正在输入
    socket.on('user-typing', (data) => {
        if (data.roomId === currentRoom && data.userId !== currentUser.id) {
            showTypingIndicator(data.username);
        }
    });
    
    // 用户停止输入
    socket.on('user-stop-typing', (data) => {
        if (data.roomId === currentRoom) {
            hideTypingIndicator(data.username);
        }
    });
    
    // 私聊消息
    socket.on('private-message', (message) => {
        handlePrivateMessage(message);
    });
    
    // 私聊消息发送确认
    socket.on('private-message-sent', (message) => {
        handlePrivateMessageSent(message);
    });
    
    // 消息撤回
    socket.on('message-recalled', (data) => {
        const messageElement = document.querySelector(`[data-message-id="${data.messageId}"]`);
        if (messageElement) {
            const messageContent = messageElement.querySelector('.message-text');
            messageContent.textContent = `${data.username} 撤回了一条消息`;
            messageElement.classList.add('message-recalled');
            
            // 移除操作按钮
            const actions = messageElement.querySelector('.message-actions');
            if (actions) actions.remove();
        }
    });
    
    // 撤回失败
    socket.on('recall-failed', (data) => {
        alert(data.error);
    });
    
    // 搜索结果
    socket.on('search-results', (data) => {
        displaySearchResults(data);
    });
    
    // 管理员相关事件
    socket.on('admin-error', (data) => {
        alert(data.error);
    });
    
    socket.on('kicked', (data) => {
        alert(`您被踢出房间: ${data.reason}`);
        if (currentRoom === data.roomId) {
            joinRoom('general'); // 回到大厅
        }
    });
    
    socket.on('banned', (data) => {
        alert(`您已被封禁: ${data.reason}`);
        logout();
    });
    
    socket.on('unbanned', (data) => {
        showNotification('您已被解封', 'success');
    });
    
    socket.on('promoted', (data) => {
        showNotification('您已被设为管理员', 'success');
        updateAdminStatus(true);
    });
    
    socket.on('demoted', (data) => {
        showNotification('您的管理员权限已被移除', 'warning');
        updateAdminStatus(false);
    });
    
    socket.on('user-kicked', (data) => {
        displaySystemMessage(`${data.username} ${data.reason}`);
    });
    
    socket.on('user-banned', (data) => {
        displaySystemMessage(`${data.username} ${data.reason}`);
    });
    
    socket.on('admin-promoted', (data) => {
        displaySystemMessage(`${data.username} 被设为管理员`);
    });
    
    socket.on('admin-demoted', (data) => {
        displaySystemMessage(`${data.username} 的管理员权限被移除`);
    });
    
    socket.on('room-settings-updated', (data) => {
        roomSettings = data.settings;
        showNotification('房间设置已更新', 'info');
        updateRoomSettingsDisplay();
    });
    
    socket.on('room-created', (data) => {
        rooms.set(data.room.id, data.room);
        updateRoomsList();
        joinRoom(data.room.id);
        closeModal('create-room-modal');
        showNotification('房间创建成功', 'success');
    });
    
    socket.on('new-room-available', (data) => {
        showNotification(`新房间可用: ${data.name}`, 'info');
    });
    
    socket.on('message-error', (data) => {
        showNotification(data.error, 'error');
    });
    
    // 连接断开
    socket.on('disconnect', () => {
        displaySystemMessage('与服务器连接断开');
    });
}

// 加入房间
function joinRoom(roomId) {
    if (currentRoom === roomId) return;
    
    // 离开当前房间
    if (currentRoom) {
        socket.emit('leave-room', currentRoom);
    }
    
    currentRoom = roomId;
    socket.emit('join-room', roomId);
    
    // 更新UI
    const room = rooms.get(roomId);
    if (room) {
        currentRoomName.textContent = room.name;
        updateRoomUserCount(room.userCount || 0);
    }
    
    // 清空消息容器
    messagesContainer.innerHTML = '';
    
    // 更新房间列表样式
    updateRoomsList();
    
    // 关闭右侧面板
    closeRightPanel();
}

// 发送消息
function sendMessage() {
    const content = messageInput.value.trim();
    if (!content || !currentRoom) return;
    
    socket.emit('send-message', {
        content: content,
        roomId: currentRoom,
        type: 'text'
    });
    
    messageInput.value = '';
    sendBtn.disabled = true;
    
    // 停止输入状态
    if (isTyping) {
        socket.emit('stop-typing', { roomId: currentRoom });
        isTyping = false;
    }
}

// 处理消息输入按键
function handleMessageKeyPress(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
}

// 处理输入状态
function handleTyping() {
    const content = messageInput.value.trim();
    sendBtn.disabled = !content;
    
    if (!currentRoom) return;
    
    if (content && !isTyping) {
        socket.emit('typing', { roomId: currentRoom });
        isTyping = true;
    }
    
    // 清除之前的计时器
    clearTimeout(typingTimer);
    
    // 设置新的计时器
    typingTimer = setTimeout(() => {
        if (isTyping) {
            socket.emit('stop-typing', { roomId: currentRoom });
            isTyping = false;
        }
    }, 2000);
}

// 显示消息
function displayMessage(message) {
    if (message.recalled) {
        displayRecalledMessage(message);
        return;
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${message.userId === currentUser.id ? 'own' : ''}`;
    messageDiv.setAttribute('data-message-id', message.id);
    
    const time = new Date(message.timestamp).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    let messageContent = '';
    
    // 根据消息类型显示不同内容
    switch (message.type) {
        case 'image':
            messageContent = `<img src="${message.fileUrl}" alt="图片" class="image-message" onclick="openImageModal('${message.fileUrl}')">`;
            break;
        case 'file':
            messageContent = createFileMessageContent(message);
            break;
        case 'voice':
            messageContent = createVoiceMessageContent(message);
            break;
        case 'emoji':
            messageContent = `<span style="font-size: 24px;">${message.content}</span>`;
            break;
        default:
            messageContent = `<div class="message-text">${escapeHtml(message.content)}</div>`;
    }
    
    // 添加操作按钮（仅自己的消息）
    const actionsHtml = message.userId === currentUser.id ? `
        <div class="message-actions">
            <button class="message-action-btn" onclick="recallMessage('${message.id}')" title="撤回">
                <i class="fas fa-undo"></i>
            </button>
        </div>
    ` : '';
    
    messageDiv.innerHTML = `
        <img src="${message.avatar}" alt="头像" class="message-avatar">
        <div class="message-content" style="position: relative;">
            <div class="message-header">
                <span class="message-username">${message.username}</span>
                <span class="message-time">${time}</span>
            </div>
            ${messageContent}
            ${actionsHtml}
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    scrollToBottom();
}

// 显示撤回的消息
function displayRecalledMessage(message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message message-recalled';
    messageDiv.setAttribute('data-message-id', message.id);
    
    const time = new Date(message.timestamp).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    messageDiv.innerHTML = `
        <img src="${message.avatar}" alt="头像" class="message-avatar">
        <div class="message-content">
            <div class="message-header">
                <span class="message-username">${message.username}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-text">${message.username} 撤回了一条消息</div>
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    scrollToBottom();
}

// 创建文件消息内容
function createFileMessageContent(message) {
    const fileExtension = message.fileName.split('.').pop().toLowerCase();
    let iconClass = 'fas fa-file';
    
    // 根据文件类型设置图标
    switch (fileExtension) {
        case 'pdf':
            iconClass = 'fas fa-file-pdf';
            break;
        case 'doc':
        case 'docx':
            iconClass = 'fas fa-file-word';
            break;
        case 'txt':
            iconClass = 'fas fa-file-alt';
            break;
        case 'zip':
        case 'rar':
            iconClass = 'fas fa-file-archive';
            break;
    }
    
    return `
        <div class="file-message">
            <div class="file-icon">
                <i class="${iconClass}"></i>
            </div>
            <div class="file-info">
                <div class="file-name">${message.fileName}</div>
                <div class="file-size">${formatFileSize(message.fileSize)}</div>
            </div>
            <button class="file-download" onclick="downloadFile('${message.fileUrl}', '${message.fileName}')">
                <i class="fas fa-download"></i>
            </button>
        </div>
    `;
}

// 显示系统消息
function displaySystemMessage(content) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'system-message';
    messageDiv.textContent = content;
    messagesContainer.appendChild(messageDiv);
    scrollToBottom();
}

// 更新房间列表
function updateRoomsList() {
    roomsList.innerHTML = '';
    
    rooms.forEach(room => {
        const roomDiv = document.createElement('div');
        roomDiv.className = `room-item ${room.id === currentRoom ? 'active' : ''}`;
        roomDiv.onclick = () => joinRoom(room.id);
        
        roomDiv.innerHTML = `
            <div class="room-info">
                <div class="room-name">${room.name}</div>
                <div class="room-users">${room.userCount || 0} 人在线</div>
            </div>
        `;
        
        roomsList.appendChild(roomDiv);
    });
}

// 更新用户列表
function updateUsersList() {
    usersList.innerHTML = '';
    onlineCount.textContent = users.size;
    
    users.forEach(user => {
        if (user.id === currentUser.id) return; // 不显示自己
        
        const userDiv = document.createElement('div');
        userDiv.className = 'user-item';
        userDiv.onclick = () => openPrivateChat(user);
        
        userDiv.innerHTML = `
            <img src="${user.avatar}" alt="头像" class="user-avatar-small">
            <div class="user-info-item">
                <div class="user-name">${user.username}</div>
                <div class="user-status-text">${user.status}</div>
            </div>
        `;
        
        usersList.appendChild(userDiv);
    });
}

// 更新房间用户数量
function updateRoomUserCount(count) {
    roomUserCount.textContent = `${count} 人在线`;
}

// 显示正在输入指示器
function showTypingIndicator(username) {
    const currentTyping = typingUsers.textContent;
    if (!currentTyping.includes(username)) {
        const users = currentTyping ? currentTyping.split(', ') : [];
        users.push(username);
        typingUsers.textContent = users.join(', ');
        typingIndicator.style.display = 'block';
    }
}

// 隐藏正在输入指示器
function hideTypingIndicator(username) {
    const currentTyping = typingUsers.textContent;
    if (currentTyping.includes(username)) {
        const users = currentTyping.split(', ').filter(u => u !== username);
        if (users.length > 0) {
            typingUsers.textContent = users.join(', ');
        } else {
            typingIndicator.style.display = 'none';
        }
    }
}

// 显示房间用户
function showRoomUsers() {
    if (!currentRoom) return;
    
    panelTitle.textContent = '房间成员';
    panelContent.innerHTML = '';
    
    // 获取当前房间的用户
    const roomUsers = Array.from(users.values()).filter(user => {
        // 这里简化处理，实际应该从服务器获取房间用户列表
        return true;
    });
    
    roomUsers.forEach(user => {
        const userDiv = document.createElement('div');
        userDiv.className = 'user-item';
        userDiv.onclick = () => openPrivateChat(user);
        
        userDiv.innerHTML = `
            <img src="${user.avatar}" alt="头像" class="user-avatar-small">
            <div class="user-info-item">
                <div class="user-name">${user.username}</div>
                <div class="user-status-text">${user.status}</div>
            </div>
        `;
        
        panelContent.appendChild(userDiv);
    });
    
    rightPanel.style.display = 'block';
}

// 关闭右侧面板
function closeRightPanel() {
    rightPanel.style.display = 'none';
}

// 打开私聊
function openPrivateChat(user) {
    if (privateChats.has(user.id)) {
        // 如果已经存在，显示窗口
        const chatWindow = privateChats.get(user.id);
        chatWindow.style.display = 'block';
        return;
    }
    
    // 创建新的私聊窗口
    const chatWindow = createPrivateChatWindow(user);
    privateChats.set(user.id, chatWindow);
    document.body.appendChild(chatWindow);
}

// 创建私聊窗口
function createPrivateChatWindow(user) {
    const template = document.getElementById('private-chat-template');
    const chatWindow = template.cloneNode(true);
    chatWindow.id = `private-chat-${user.id}`;
    chatWindow.style.display = 'block';
    
    // 设置用户信息
    const avatar = chatWindow.querySelector('.chat-avatar');
    const username = chatWindow.querySelector('.chat-username');
    avatar.src = user.avatar;
    username.textContent = user.username;
    
    // 设置事件监听
    const closeBtn = chatWindow.querySelector('.close-btn');
    const minimizeBtn = chatWindow.querySelector('.minimize-btn');
    const sendBtn = chatWindow.querySelector('.send-private-btn');
    const input = chatWindow.querySelector('textarea');
    
    closeBtn.onclick = () => {
        chatWindow.remove();
        privateChats.delete(user.id);
    };
    
    minimizeBtn.onclick = () => {
        chatWindow.style.display = 'none';
    };
    
    sendBtn.onclick = () => sendPrivateMessage(user.id, input, chatWindow);
    
    input.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendPrivateMessage(user.id, input, chatWindow);
        }
    });
    
    return chatWindow;
}

// 发送私聊消息
function sendPrivateMessage(receiverId, input, chatWindow) {
    const content = input.value.trim();
    if (!content) return;
    
    socket.emit('private-message', {
        receiverId: receiverId,
        content: content,
        type: 'text'
    });
    
    input.value = '';
}

// 处理接收到的私聊消息
function handlePrivateMessage(message) {
    let chatWindow = privateChats.get(message.senderId);
    
    if (!chatWindow) {
        // 创建新的私聊窗口
        const sender = users.get(message.senderId);
        if (sender) {
            chatWindow = createPrivateChatWindow(sender);
            privateChats.set(message.senderId, chatWindow);
            document.body.appendChild(chatWindow);
        }
    }
    
    if (chatWindow) {
        displayPrivateMessage(chatWindow, message, false);
    }
}

// 处理发送的私聊消息确认
function handlePrivateMessageSent(message) {
    const chatWindow = privateChats.get(message.receiverId);
    if (chatWindow) {
        displayPrivateMessage(chatWindow, message, true);
    }
}

// 显示私聊消息
function displayPrivateMessage(chatWindow, message, isSent) {
    const messagesContainer = chatWindow.querySelector('.private-messages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isSent ? 'own' : ''}`;
    
    const time = new Date(message.timestamp).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    messageDiv.innerHTML = `
        <div class="message-content">
            <div class="message-header">
                <span class="message-username">${isSent ? '我' : message.senderName}</span>
                <span class="message-time">${time}</span>
            </div>
            <div class="message-text">${escapeHtml(message.content)}</div>
        </div>
    `;
    
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// 退出登录
function logout() {
    if (socket) {
        socket.disconnect();
    }
    
    // 清理状态
    currentUser = null;
    currentRoom = null;
    rooms.clear();
    users.clear();
    privateChats.forEach(chatWindow => chatWindow.remove());
    privateChats.clear();
    
    // 显示登录界面
    chatContainer.style.display = 'none';
    loginContainer.style.display = 'flex';
    usernameInput.value = '';
}

// 工具函数
function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 处理窗口大小变化
window.addEventListener('resize', () => {
    scrollToBottom();
});

// 新功能函数

// 搜索消息
function performSearch() {
    const query = searchInput.value.trim();
    if (!query || !currentRoom) return;
    
    socket.emit('search-messages', {
        query: query,
        roomId: currentRoom
    });
}

function handleSearchKeyPress(e) {
    if (e.key === 'Enter') {
        performSearch();
    }
}

// 显示搜索结果
function displaySearchResults(data) {
    // 移除之前的搜索结果
    const existingResults = document.querySelector('.search-results');
    if (existingResults) {
        existingResults.remove();
    }
    
    if (data.results.length === 0) {
        alert('没有找到相关消息');
        return;
    }
    
    const resultsDiv = document.createElement('div');
    resultsDiv.className = 'search-results';
    
    data.results.forEach(message => {
        const resultItem = document.createElement('div');
        resultItem.className = 'search-result-item';
        
        const time = new Date(message.timestamp).toLocaleString('zh-CN');
        const highlightedContent = message.content.replace(
            new RegExp(data.query, 'gi'),
            `<span class="search-highlight">$&</span>`
        );
        
        resultItem.innerHTML = `
            <div class="search-result-content">${highlightedContent}</div>
            <div class="search-result-meta">${message.username} - ${time}</div>
        `;
        
        resultItem.onclick = () => {
            // 滚动到对应消息
            const messageElement = document.querySelector(`[data-message-id="${message.id}"]`);
            if (messageElement) {
                messageElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
                messageElement.style.backgroundColor = '#fff3cd';
                setTimeout(() => {
                    messageElement.style.backgroundColor = '';
                }, 2000);
            }
            resultsDiv.remove();
        };
        
        resultsDiv.appendChild(resultItem);
    });
    
    // 添加到搜索容器
    const searchContainer = document.querySelector('.search-container');
    searchContainer.style.position = 'relative';
    searchContainer.appendChild(resultsDiv);
    
    // 点击外部关闭搜索结果
    setTimeout(() => {
        document.addEventListener('click', function closeResults(e) {
            if (!searchContainer.contains(e.target)) {
                resultsDiv.remove();
                document.removeEventListener('click', closeResults);
            }
        });
    }, 100);
}

// 表情功能
function toggleEmojiPicker() {
    emojiPicker.style.display = emojiPicker.style.display === 'none' ? 'block' : 'none';
}

function insertEmoji(emoji) {
    const cursorPos = messageInput.selectionStart;
    const textBefore = messageInput.value.substring(0, cursorPos);
    const textAfter = messageInput.value.substring(cursorPos);
    
    messageInput.value = textBefore + emoji + textAfter;
    messageInput.focus();
    messageInput.setSelectionRange(cursorPos + emoji.length, cursorPos + emoji.length);
    
    emojiPicker.style.display = 'none';
    sendBtn.disabled = false;
}

// 文件上传
function handleFileUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    // 检查文件大小
    if (file.size > 10 * 1024 * 1024) {
        alert('文件大小不能超过10MB');
        return;
    }
    
    const formData = new FormData();
    formData.append('file', file);
    
    // 显示上传进度
    showUploadProgress(file.name);
    
    fetch('/upload', {
        method: 'POST',
        body: formData
    })
    .then(response => response.json())
    .then(data => {
        hideUploadProgress();
        
        if (data.success) {
            // 发送文件消息
            const messageType = file.type.startsWith('image/') ? 'image' : 'file';
            
            socket.emit('send-message', {
                content: messageType === 'image' ? '发送了一张图片' : `发送了文件: ${data.originalname}`,
                type: messageType,
                roomId: currentRoom,
                fileName: data.originalname,
                fileSize: data.size,
                fileUrl: data.url
            });
        } else {
            alert('文件上传失败: ' + data.error);
        }
    })
    .catch(error => {
        hideUploadProgress();
        alert('文件上传失败: ' + error.message);
    });
    
    // 清空文件输入
    e.target.value = '';
}

// 上传进度显示
function showUploadProgress(fileName) {
    const progressDiv = document.createElement('div');
    progressDiv.className = 'upload-progress';
    progressDiv.id = 'upload-progress';
    
    progressDiv.innerHTML = `
        <div>正在上传: ${fileName}</div>
        <div class="upload-progress-bar">
            <div class="upload-progress-fill" style="width: 0%"></div>
        </div>
    `;
    
    document.body.appendChild(progressDiv);
    
    // 模拟进度
    let progress = 0;
    const interval = setInterval(() => {
        progress += Math.random() * 30;
        if (progress > 90) progress = 90;
        
        const fill = progressDiv.querySelector('.upload-progress-fill');
        if (fill) {
            fill.style.width = progress + '%';
        }
        
        if (progress >= 90) {
            clearInterval(interval);
        }
    }, 200);
}

function hideUploadProgress() {
    const progressDiv = document.getElementById('upload-progress');
    if (progressDiv) {
        const fill = progressDiv.querySelector('.upload-progress-fill');
        if (fill) {
            fill.style.width = '100%';
        }
        
        setTimeout(() => {
            progressDiv.remove();
        }, 500);
    }
}

// 撤回消息
function recallMessage(messageId) {
    if (confirm('确定要撤回这条消息吗？')) {
        socket.emit('recall-message', {
            messageId: messageId,
            roomId: currentRoom
        });
    }
}

// 文件下载
function downloadFile(url, fileName) {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
}

// 打开图片模态框
function openImageModal(imageUrl) {
    // 创建模态框
    const modal = document.createElement('div');
    modal.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.8);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 10000;
        cursor: pointer;
    `;
    
    const img = document.createElement('img');
    img.src = imageUrl;
    img.style.cssText = `
        max-width: 90%;
        max-height: 90%;
        border-radius: 10px;
    `;
    
    modal.appendChild(img);
    document.body.appendChild(modal);
    
    modal.onclick = () => modal.remove();
}

// 格式化文件大小
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

// 语音录制功能
async function startVoiceRecording() {
    if (isRecording) return;
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorder = new MediaRecorder(stream);
        audioChunks = [];
        
        mediaRecorder.ondataavailable = (event) => {
            audioChunks.push(event.data);
        };
        
        mediaRecorder.onstop = () => {
            const audioBlob = new Blob(audioChunks, { type: 'audio/wav' });
            uploadVoiceMessage(audioBlob);
            stream.getTracks().forEach(track => track.stop());
        };
        
        mediaRecorder.start();
        isRecording = true;
        recordingStartTime = Date.now();
        
        // 显示录制界面
        voiceRecorder.style.display = 'block';
        
        // 开始计时
        recordingTimer = setInterval(updateRecordingTime, 100);
        
    } catch (error) {
        alert('无法访问麦克风，请检查权限设置');
    }
}

function cancelVoiceRecording() {
    if (!isRecording) return;
    
    mediaRecorder.stop();
    isRecording = false;
    clearInterval(recordingTimer);
    voiceRecorder.style.display = 'none';
    audioChunks = [];
}

function stopVoiceRecording() {
    if (!isRecording) return;
    
    mediaRecorder.stop();
    isRecording = false;
    clearInterval(recordingTimer);
    voiceRecorder.style.display = 'none';
}

function updateRecordingTime() {
    const elapsed = Date.now() - recordingStartTime;
    const seconds = Math.floor(elapsed / 1000);
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    
    recordingTime.textContent = `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    
    // 最大录制时间60秒
    if (seconds >= 60) {
        stopVoiceRecording();
    }
}

async function uploadVoiceMessage(audioBlob) {
    const formData = new FormData();
    formData.append('file', audioBlob, 'voice-message.wav');
    
    try {
        const response = await fetch('/upload', {
            method: 'POST',
            body: formData
        });
        
        const data = await response.json();
        
        if (data.success) {
            const duration = Math.floor((Date.now() - recordingStartTime) / 1000);
            
            socket.emit('send-message', {
                content: '发送了一条语音消息',
                type: 'voice',
                roomId: currentRoom,
                fileUrl: data.url,
                voiceDuration: duration
            });
        } else {
            alert('语音上传失败: ' + data.error);
        }
    } catch (error) {
        alert('语音上传失败: ' + error.message);
    }
}

function createVoiceMessageContent(message) {
    const duration = message.voiceDuration || 0;
    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    const durationText = `${minutes}:${seconds.toString().padStart(2, '0')}`;
    
    return `
        <div class="voice-message" data-audio-url="${message.fileUrl}">
            <button class="voice-play-btn" onclick="toggleVoicePlayback(this)">
                <i class="fas fa-play"></i>
            </button>
            <div class="voice-waveform">
                <div class="voice-progress" style="width: 0%"></div>
            </div>
            <span class="voice-duration">${durationText}</span>
        </div>
    `;
}

function toggleVoicePlayback(button) {
    const voiceMessage = button.closest('.voice-message');
    const audioUrl = voiceMessage.dataset.audioUrl;
    const icon = button.querySelector('i');
    const progress = voiceMessage.querySelector('.voice-progress');
    
    // 停止其他正在播放的音频
    document.querySelectorAll('audio').forEach(audio => {
        if (!audio.paused) {
            audio.pause();
            audio.currentTime = 0;
        }
    });
    
    // 重置所有播放按钮
    document.querySelectorAll('.voice-play-btn i').forEach(i => {
        i.className = 'fas fa-play';
    });
    
    let audio = voiceMessage.querySelector('audio');
    if (!audio) {
        audio = new Audio(audioUrl);
        voiceMessage.appendChild(audio);
        
        audio.addEventListener('timeupdate', () => {
            const progressPercent = (audio.currentTime / audio.duration) * 100;
            progress.style.width = progressPercent + '%';
        });
        
        audio.addEventListener('ended', () => {
            icon.className = 'fas fa-play';
            progress.style.width = '0%';
        });
    }
    
    if (audio.paused) {
        audio.play();
        icon.className = 'fas fa-pause';
    } else {
        audio.pause();
        icon.className = 'fas fa-play';
    }
}

// 主题切换
function toggleTheme() {
    isDarkMode = !isDarkMode;
    document.body.classList.toggle('dark-mode', isDarkMode);
    
    const icon = themeToggle.querySelector('i');
    icon.className = isDarkMode ? 'fas fa-sun' : 'fas fa-moon';
    
    // 保存主题设置
    localStorage.setItem('darkMode', isDarkMode);
}

// 通知功能
function toggleNotifications() {
    if (!notificationsEnabled) {
        requestNotificationPermission();
    } else {
        notificationsEnabled = false;
        updateNotificationButton();
    }
}

function requestNotificationPermission() {
    if ('Notification' in window) {
        if (Notification.permission === 'default') {
            document.getElementById('notification-permission').style.display = 'block';
        } else if (Notification.permission === 'granted') {
            enableNotifications();
        }
    }
}

function enableNotifications() {
    notificationsEnabled = true;
    updateNotificationButton();
    document.getElementById('notification-permission').style.display = 'none';
    showNotification('通知已启用', 'success');
}

function dismissNotifications() {
    document.getElementById('notification-permission').style.display = 'none';
}

function updateNotificationButton() {
    const icon = notificationToggle.querySelector('i');
    icon.className = notificationsEnabled ? 'fas fa-bell' : 'fas fa-bell-slash';
    notificationToggle.title = notificationsEnabled ? '关闭通知' : '开启通知';
}

function showNotification(message, type = 'info') {
    // 浏览器通知
    if (notificationsEnabled && Notification.permission === 'granted') {
        new Notification('聊天室通知', {
            body: message,
            icon: '/favicon.ico'
        });
    }
    
    // 页面内通知
    const notification = document.createElement('div');
    notification.className = `toast toast-${type}`;
    notification.textContent = message;
    
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        border-radius: 8px;
        color: white;
        z-index: 10000;
        animation: slideInRight 0.3s ease-out;
    `;
    
    switch (type) {
        case 'success':
            notification.style.background = '#27ae60';
            break;
        case 'error':
            notification.style.background = '#e74c3c';
            break;
        case 'warning':
            notification.style.background = '#f39c12';
            break;
        default:
            notification.style.background = '#3498db';
    }
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.remove();
    }, 3000);
}

// 管理员功能
function updateAdminStatus(isAdmin) {
    currentUserRole = isAdmin ? 'admin' : 'user';
    
    // 显示/隐藏管理员按钮
    document.querySelectorAll('.admin-only').forEach(element => {
        element.style.display = isAdmin ? 'block' : 'none';
    });
}

function switchTab(tabName) {
    // 切换标签按钮状态
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    
    // 切换内容
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`${tabName}-tab`).classList.add('active');
    
    if (tabName === 'users') {
        loadAdminUsersList();
    } else if (tabName === 'settings') {
        loadRoomSettings();
    }
}

function loadAdminUsersList() {
    const usersList = document.getElementById('admin-users-list');
    usersList.innerHTML = '';
    
    users.forEach(user => {
        const userItem = document.createElement('div');
        userItem.className = 'admin-user-item';
        
        const isAdmin = rooms.get(currentRoom)?.admins?.has(user.id) || false;
        
        userItem.innerHTML = `
            <div class="admin-user-info">
                <img src="${user.avatar}" alt="头像" class="admin-user-avatar">
                <div class="admin-user-details">
                    <div class="admin-user-name">${user.username}</div>
                    <div class="admin-user-role">${isAdmin ? '管理员' : '普通用户'}</div>
                </div>
            </div>
            <div class="admin-user-actions">
                ${!isAdmin ? `<button class="admin-action-btn primary" onclick="adminAction('make-admin', '${user.id}')">设为管理员</button>` : ''}
                ${isAdmin ? `<button class="admin-action-btn" onclick="adminAction('remove-admin', '${user.id}')">移除管理员</button>` : ''}
                <button class="admin-action-btn" onclick="adminAction('kick', '${user.id}')">踢出</button>
                <button class="admin-action-btn danger" onclick="adminAction('ban', '${user.id}')">封禁</button>
            </div>
        `;
        
        usersList.appendChild(userItem);
    });
}

function adminAction(action, targetUserId) {
    let reason = '';
    
    if (action === 'kick' || action === 'ban') {
        reason = prompt(`请输入${action === 'kick' ? '踢出' : '封禁'}原因:`);
        if (reason === null) return; // 用户取消
    }
    
    socket.emit('admin-action', {
        action: action,
        roomId: currentRoom,
        targetUserId: targetUserId,
        reason: reason
    });
}

function loadRoomSettings() {
    const room = rooms.get(currentRoom);
    if (!room) return;
    
    const settings = room.settings || {};
    
    document.getElementById('allow-file-upload').checked = settings.allowFileUpload !== false;
    document.getElementById('allow-voice-message').checked = settings.allowVoiceMessage !== false;
    document.getElementById('max-message-length').value = settings.maxMessageLength || 1000;
    document.getElementById('slow-mode').value = settings.slowMode || 0;
}

function saveRoomSettings() {
    const settings = {
        allowFileUpload: document.getElementById('allow-file-upload').checked,
        allowVoiceMessage: document.getElementById('allow-voice-message').checked,
        maxMessageLength: parseInt(document.getElementById('max-message-length').value),
        slowMode: parseInt(document.getElementById('slow-mode').value)
    };
    
    socket.emit('update-room-settings', {
        roomId: currentRoom,
        settings: settings
    });
}

function updateRoomSettingsDisplay() {
    // 更新房间列表中的设置指示器
    updateRoomsList();
}

// 创建房间
function handleCreateRoom(e) {
    e.preventDefault();
    
    const name = document.getElementById('room-name').value.trim();
    const description = document.getElementById('room-description').value.trim();
    const isPrivate = document.getElementById('room-private').checked;
    
    if (!name) {
        alert('请输入房间名称');
        return;
    }
    
    socket.emit('create-room', {
        name: name,
        description: description,
        isPrivate: isPrivate
    });
}

// 模态框控制
function openModal(modalId) {
    document.getElementById(modalId).style.display = 'flex';
    
    if (modalId === 'admin-modal') {
        switchTab('users');
    }
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
    
    // 清空表单
    if (modalId === 'create-room-modal') {
        document.getElementById('create-room-form').reset();
    }
}

// 初始化设置
function initializeSettings() {
    // 加载保存的主题设置
    const savedTheme = localStorage.getItem('darkMode');
    if (savedTheme === 'true') {
        toggleTheme();
    }
    
    // 检查通知权限
    if ('Notification' in window && Notification.permission === 'granted') {
        enableNotifications();
    }
}

// 页面卸载时断开连接
window.addEventListener('beforeunload', () => {
    if (socket) {
        socket.disconnect();
    }
});