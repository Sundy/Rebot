const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { userOps, skinOps } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

/**
 * 注册新用户（默认皮肤与选中皮肤为黑色）
 */
async function register(username, password) {
    try {
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = userOps.create(username, hashedPassword);

        // Give default black skin and set as selected
        skinOps.addSkin(result.lastInsertRowid, '#000000');
        userOps.updateSelectedSkin(result.lastInsertRowid, '#000000');

        const token = jwt.sign({ userId: result.lastInsertRowid }, JWT_SECRET);
        return { success: true, token, userId: result.lastInsertRowid };
    } catch (error) {
        return { success: false, error: 'Username already exists' };
    }
}

// Login user
async function login(username, password) {
    const user = userOps.findByUsername(username);

    if (!user) {
        return { success: false, error: 'User not found' };
    }

    const validPassword = await bcrypt.compare(password, user.password);

    if (!validPassword) {
        return { success: false, error: 'Invalid password' };
    }

    const token = jwt.sign({ userId: user.id }, JWT_SECRET);
    return { success: true, token, userId: user.id };
}

// Verify token
function verifyToken(token) {
    try {
        return jwt.verify(token, JWT_SECRET);
    } catch (error) {
        return null;
    }
}

module.exports = { register, login, verifyToken };
