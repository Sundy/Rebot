const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'game.db'));

// Initialize database tables
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        currency INTEGER DEFAULT 100,
        xp INTEGER DEFAULT 0,
        level INTEGER DEFAULT 1,
        selected_skin TEXT DEFAULT '#000000',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS skins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        color TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id),
        UNIQUE(user_id, color)
    );
`);

// User operations
const userOps = {
    create: (username, hashedPassword) => {
        const stmt = db.prepare('INSERT INTO users (username, password) VALUES (?, ?)');
        return stmt.run(username, hashedPassword);
    },

    findByUsername: (username) => {
        const stmt = db.prepare('SELECT * FROM users WHERE username = ?');
        return stmt.get(username);
    },

    findById: (id) => {
        const stmt = db.prepare('SELECT * FROM users WHERE id = ?');
        return stmt.get(id);
    },

    /**
     * 更新用户金币，且不低于 0
     * @param {number} userId 用户ID
     * @param {number} amount 增量（可为负）
     */
    updateCurrency: (userId, amount) => {
        const stmt = db.prepare('UPDATE users SET currency = MAX(currency + ?, 0) WHERE id = ?');
        return stmt.run(amount, userId);
    },

    /**
     * 更新用户经验与等级（300 经验升一级）
     * @param {number} userId 用户ID
     * @param {number} amount 增加的经验值
     */
    updateXP: (userId, amount) => {
        const user = userOps.findById(userId);
        const newXP = user.xp + amount;
        const newLevel = Math.floor(newXP / 300) + 1;

        const stmt = db.prepare('UPDATE users SET xp = ?, level = ? WHERE id = ?');
        return stmt.run(newXP, newLevel, userId);
    },

    updateSelectedSkin: (userId, color) => {
        const stmt = db.prepare('UPDATE users SET selected_skin = ? WHERE id = ?');
        return stmt.run(color, userId);
    }
};

// Skin operations
const skinOps = {
    getUserSkins: (userId) => {
        const stmt = db.prepare('SELECT color FROM skins WHERE user_id = ?');
        return stmt.all(userId);
    },

    addSkin: (userId, color) => {
        const stmt = db.prepare('INSERT INTO skins (user_id, color) VALUES (?, ?)');
        return stmt.run(userId, color);
    },

    hasSkin: (userId, color) => {
        const stmt = db.prepare('SELECT * FROM skins WHERE user_id = ? AND color = ?');
        return stmt.get(userId, color) !== undefined;
    }
};

module.exports = { db, userOps, skinOps };
