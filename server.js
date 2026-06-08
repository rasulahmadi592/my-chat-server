const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const MESSAGES_FILE = path.join(__dirname, 'messages_db.json');

// خواندن پیام‌ها از فایل JSON
let messagesDatabase = [];
if (fs.existsSync(MESSAGES_FILE)) {
    try {
        messagesDatabase = JSON.parse(fs.readFileSync(MESSAGES_FILE, 'utf8'));
    } catch (e) {
        messagesDatabase = [];
    }
}

// ذخیره پیام‌ها روی هارد کامپیوتر
function saveMessagesToDisk() {
    fs.writeFileSync(MESSAGES_FILE, JSON.stringify(messagesDatabase, null, 2), 'utf8');
}

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// کاربران آنلاین
let onlineUsers = {};

io.on('connection', (socket) => {
    
    socket.on('user_login', (userData) => {
        socket.userData = userData;
        onlineUsers[userData.username] = {
            id: socket.id,
            name: userData.firstname + ' ' + userData.lastname,
            username: userData.username
        };
        
        // ارسال لیست کاربران و تاریخچه برای کاربر جدید
        io.emit('update_users_list', Object.values(onlineUsers));
        socket.emit('load_history', messagesDatabase);
    });

    socket.on('send_message', (msgData) => {
        if (!socket.userData) return;

        const newMsg = {
            id: Date.now().toString(),
            senderUsername: socket.userData.username,
            senderName: socket.userData.firstname + ' ' + socket.userData.lastname,
            type: msgData.type || 'text',
            text: msgData.text || '',
            mediaUrl: msgData.mediaUrl || '',
            fileName: msgData.fileName || '',
            fileSize: msgData.fileSize || '',
            duration: msgData.duration || '',
            target: msgData.target || 'group',
            time: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
        };

        messagesDatabase.push(newMsg);
        saveMessagesToDisk();

        // مسیردهی هوشمند پیام (گروه، پیام‌های ذخیره‌شده، یا پی‌وی خصوصی)
        if (newMsg.target === 'group') {
            io.emit('receive_message', newMsg);
        } else if (newMsg.target === 'saved_messages') {
            socket.emit('receive_message', newMsg);
        } else {
            // چت خصوصی
            socket.emit('receive_message', newMsg);
            const targetSocketInfo = onlineUsers[newMsg.target];
            if (targetSocketInfo && targetSocketInfo.id !== socket.id) {
                io.to(targetSocketInfo.id).emit('receive_message', newMsg);
            }
        }
    });

    socket.on('disconnect', () => {
        if (socket.userData && onlineUsers[socket.userData.username]) {
            delete onlineUsers[socket.userData.username];
            io.emit('update_users_list', Object.values(onlineUsers));
        }
    });
});

const PORT = 8080;
server.listen(PORT, () => {
    console.log("سرور رایکا با موفقیت در پورت " + PORT + " روشن شد.");
});