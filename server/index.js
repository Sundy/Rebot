require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { register, login, verifyToken } = require('./auth');
const { db, userOps, skinOps } = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.get('/', (req, res) => {
    res.send('Stickman Fight Server is running');
});

// Health check endpoint for Docker
app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth routes
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    const result = await register(username, password);
    res.json(result);
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const result = await login(username, password);
    res.json(result);
});

app.get('/api/user/:id', (req, res) => {
    const user = userOps.findById(req.params.id);
    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }
    const skins = skinOps.getUserSkins(user.id);
    res.json({
        id: user.id,
        username: user.username,
        currency: user.currency,
        xp: user.xp,
        level: user.level,
        selectedSkin: user.selected_skin,
        skins: skins.map(s => s.color)
    });
});

app.post('/api/buy-skin', (req, res) => {
    const { userId, color } = req.body;
    const user = userOps.findById(userId);

    if (!user) {
        return res.status(404).json({ error: 'User not found' });
    }

    if (skinOps.hasSkin(userId, color)) {
        return res.status(400).json({ error: 'Already own this skin' });
    }

    const skinPrice = color === 'gradient-gold-white' ? 168 : (color === 'gradient-blue-purple' ? 100 : 50);
    if (user.currency < skinPrice) {
        return res.status(400).json({ error: 'Not enough currency' });
    }

    userOps.updateCurrency(userId, -skinPrice);
    skinOps.addSkin(userId, color);

    res.json({ success: true });
});

app.post('/api/select-skin', (req, res) => {
    const { userId, color } = req.body;

    if (!skinOps.hasSkin(userId, color)) {
        return res.status(400).json({ error: 'Skin not owned' });
    }

    userOps.updateSelectedSkin(userId, color);
    res.json({ success: true });
});

// Socket.io
const { Matchmaker } = require('./game');
const matchmaker = new Matchmaker(io);

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);

    socket.on('authenticate', (token) => {
        const decoded = verifyToken(token);
        if (decoded) {
            socket.userId = decoded.userId;
            console.log(`User ${decoded.userId} authenticated`);
        }
    });

    socket.on('join_queue', (data) => {
        if (!socket.userId) return;
        const user = userOps.findById(socket.userId);
        matchmaker.addToQueue(socket, socket.userId, user.selected_skin, user.level);
    });

    socket.on('player_input', (input) => {
        if (!socket.userId) return;
        matchmaker.handleInput(socket.userId, input);
    });

    /**
     * 连接断开时的处理：
     * - 从匹配队列移除
     * - 若在对局中，判对手胜并结算（确保失败方提示与扣币）
     */
    socket.on('disconnect', () => {
        if (socket.userId) {
            matchmaker.removeFromQueue(socket.userId);

            const gameId = matchmaker.playerToGame.get(socket.userId);
            if (gameId) {
                const game = matchmaker.games.get(gameId);
                if (game) {
                    const winnerId = (game.player1.id === socket.userId) ? game.player2.id : game.player1.id;
                    matchmaker.endGame(gameId, winnerId);
                }
            }
        }
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3001;
// 启动时清理历史负值，统一设为 0
db.exec('UPDATE users SET currency = MAX(currency, 0)');
server.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
