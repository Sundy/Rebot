// Matchmaking and game logic
const { userOps } = require('./db');

class GameRoom {
    constructor(id, player1, player2, isBot = false) {
        this.id = id;
        this.player1 = player1;
        this.player2 = player2;
        this.isBot = isBot;
        const p1Level = player1.level || 1;
        const p2Level = player2.level || 1;
        const p1MaxHealth = 10000 + (p1Level - 1) * 80;
        const p2MaxHealth = this.isBot ? p1MaxHealth : 10000 + (p2Level - 1) * 80;
        this.gameState = {
            players: {
                [player1.id]: {
                    x: 200,
                    y: 400,
                    vx: 0,
                    vy: 0,
                    health: p1MaxHealth,
                    facing: 1,
                    isAttacking: false,
                    isDefending: false,
                    color: player1.color,
                    level: p1Level,
                    maxHealth: p1MaxHealth,
                    invulnerableUntil: 0,
                    lastJumpTime: 0
                },
                [player2.id]: {
                    x: 600,
                    y: 400,
                    vx: 0,
                    vy: 0,
                    health: p2MaxHealth,
                    facing: -1,
                    isAttacking: false,
                    isDefending: false,
                    color: player2.color,
                    level: p2Level,
                    maxHealth: p2MaxHealth,
                    invulnerableUntil: 0,
                    lastJumpTime: 0
                }
            },
            winner: null
        };
        this.lastUpdate = Date.now();
        this.botNextAttackTime = 0;
    }

    /**
     * 帧更新与AI逻辑
     * - 物理更新
     * - AI攻击频率：至少间隔 1000ms
     */
    update() {
        const now = Date.now();
        const dt = (now - this.lastUpdate) / 1000;
        this.lastUpdate = now;

        // Physics update
        Object.keys(this.gameState.players).forEach(playerId => {
            const player = this.gameState.players[playerId];

            // Gravity
            player.vy += 980 * dt;

            // Update position
            player.x += player.vx * dt;
            player.y += player.vy * dt;

            // Ground collision
            if (player.y >= 400) {
                player.y = 400;
                player.vy = 0;
            }

            // Wall collision
            if (player.x < 50) player.x = 50;
            if (player.x > 750) player.x = 750;
        });

        // Bot AI
        if (this.isBot) {
            const botId = this.player2.id;
            const playerId = this.player1.id;
            const bot = this.gameState.players[botId];
            const player = this.gameState.players[playerId];

            // Simple AI: move towards player and attack
            const dx = player.x - bot.x;
            if (Math.abs(dx) > 100) {
                const botSpeed = 150 + Math.max(0, (bot.level || 1) - 1) * 10;
                bot.vx = dx > 0 ? botSpeed : -botSpeed;
                bot.facing = dx > 0 ? 1 : -1;
            } else {
                bot.vx = 0;
                // 近身且冷却结束时攻击（AI攻击间隔≥1200ms）
                if (Math.abs(dx) < 80 && !bot.isAttacking && now >= this.botNextAttackTime) {
                    bot.isAttacking = true;
                    this.checkAttackHit(botId);
                    setTimeout(() => {
                        bot.isAttacking = false;
                    }, 200);
                    this.botNextAttackTime = now + 1000;
                }
            }
        }

        return this.gameState;
    }

    /**
     * 处理玩家输入
     * - 向前位移（原“跳跃”键）：4秒冷却；触发后无敌 1.5 秒
     */
    handleInput(playerId, input) {
        const player = this.gameState.players[playerId];
        if (!player) return;

        const moveSpeed = 200 + Math.max(0, (player.level || 1) - 1) * 10;
        if (input.left) {
            player.vx = -moveSpeed;
            player.facing = -1;
        } else if (input.right) {
            player.vx = moveSpeed;
            player.facing = 1;
        } else {
            player.vx = 0;
        }

        if (input.jump && player.y >= 400) {
            const now = Date.now();
            if (!player.lastJumpTime || now - player.lastJumpTime >= 4000) {
                const prevX = player.x;
                const dashDistance = 150;
                const newX = player.x + player.facing * dashDistance;
                player.x = Math.max(50, Math.min(750, newX));
                player.lastJumpTime = now;
                player.invulnerableUntil = now + 1500;
                this.emitGameEvent(playerId, 'dash', { fromX: prevX, toX: player.x, y: player.y });
            }
        }

        if (input.attack && !player.isAttacking && !player.isDefending) {
            player.isAttacking = true;
            this.checkAttackHit(playerId);
            setTimeout(() => {
                player.isAttacking = false;
            }, 200);
        }

        // Defense
        player.isDefending = input.defend;
    }

    /**
     * 处理攻击命中与伤害
     * - 正常命中伤害：30（玩家对AI时为5）
     * - 防御命中伤害：10（玩家对AI时为2）
     * - 位移无敌：位移后 1.5s 内免疫伤害
     * - 当目标血量 <= 0 时设置胜者为攻击者
     */
    checkAttackHit(attackerId) {
        const attacker = this.gameState.players[attackerId];
        // Fix: Convert attackerId to string for comparison because Object.keys returns strings
        const targetId = Object.keys(this.gameState.players).find(id => id !== String(attackerId));
        const target = this.gameState.players[targetId];

        const distance = Math.abs(attacker.x - target.x);
        const attackerLevel = this.gameState.players[attackerId]?.level || 1;
        const rangeBonus = Math.max(0, (attackerLevel - 1) * 3);
        const attackRange = 80 + rangeBonus;

        if (distance < attackRange) {
            const now = Date.now();
            // 跳跃无敌判定
            if (target.invulnerableUntil && now < target.invulnerableUntil) {
                this.emitGameEvent(targetId, 'evaded');
                return;
            }
            // 根据对局与攻击者身份调整伤害
            const attackerIsHumanVsAI = this.isBot && String(attackerId) === String(this.player1.id);
            const attackerIsAI = this.isBot && String(attackerId) === String(this.player2.id);
            const attackBonus = Math.max(0, (attackerLevel - 1) * 8);
            let normalDamage;
            let defenseDamage;

            if (attackerIsAI) {
                const targetLevel = this.gameState.players[targetId]?.level || 1;
                normalDamage = targetLevel * 30;
                defenseDamage = Math.floor(normalDamage / 3);
            } else {
                normalDamage = (attackerIsHumanVsAI ? 5 : 30) + attackBonus;
                defenseDamage = (attackerIsHumanVsAI ? 2 : 10) + Math.floor(attackBonus / 2);
            }
            // Check if target is defending
            if (target.isDefending) {
                // 防御时减伤
                target.health -= defenseDamage;
                this.emitGameEvent(targetId, 'defended');
            } else {
                // 正常伤害
                target.health -= normalDamage;
                this.emitGameEvent(targetId, 'hit');
            }

            if (target.health <= 0) {
                this.gameState.winner = attackerId;
            }
        }
    }

    emitGameEvent(playerId, eventType, payload) {
        // Store event for broadcasting
        if (!this.gameState.events) {
            this.gameState.events = [];
        }
        this.gameState.events.push({ playerId, eventType, payload, timestamp: Date.now() });
    }
}

class Matchmaker {
    constructor(io) {
        this.io = io;
        this.queue = [];
        this.games = new Map();
        this.playerToGame = new Map();
    }

    addToQueue(socket, userId, color, level = 1) {
        // Check if already in queue
        if (this.queue.find(p => p.userId === userId)) {
            return;
        }

        this.queue.push({ socket, userId, color, level });
        console.log(`Player ${userId} joined queue. Queue size: ${this.queue.length}`);

        // Try to match
        if (this.queue.length >= 2) {
            const p1 = this.queue.shift();
            const p2 = this.queue.shift();
            this.createGame(p1, p2, false);
        } else {
            // Start timeout for bot match
            setTimeout(() => {
                const playerIndex = this.queue.findIndex(p => p.userId === userId);
                if (playerIndex !== -1) {
                    const player = this.queue.splice(playerIndex, 1)[0];
                    this.createBotGame(player);
                }
            }, 5000); // 5 seconds timeout
        }
    }

    createGame(p1, p2, isBot) {
        const gameId = `game_${Date.now()}`;
        const game = new GameRoom(
            gameId,
            { id: p1.userId, socket: p1.socket, color: p1.color, level: p1.level || 1 },
            { id: p2.userId, socket: p2.socket, color: p2.color, level: p2.level || 1 },
            isBot
        );

        this.games.set(gameId, game);
        this.playerToGame.set(p1.userId, gameId);
        this.playerToGame.set(p2.userId, gameId);

        // Notify players
        p1.socket.emit('game_start', {
            gameId,
            playerId: p1.userId,
            opponentId: p2.userId,
            isBot
        });

        if (!isBot) {
            p2.socket.emit('game_start', {
                gameId,
                playerId: p2.userId,
                opponentId: p1.userId,
                isBot: false
            });
        }

        // Start game loop
        this.startGameLoop(gameId);
    }

    createBotGame(player) {
        const botId = 'bot_' + Date.now();
        this.createGame(
            player,
            { userId: botId, socket: null, color: '#0000FF', level: 1 },
            true
        );
    }

    startGameLoop(gameId) {
        const interval = setInterval(() => {
            const game = this.games.get(gameId);
            if (!game) {
                clearInterval(interval);
                return;
            }

            const state = game.update();

            // Broadcast state
            const p1 = game.player1.socket;
            const p2 = game.player2.socket;

            if (p1) p1.emit('game_update', state);
            if (p2 && !game.isBot) p2.emit('game_update', state);

            // Clear events after broadcasting so they are only processed once
            if (game.gameState.events) {
                game.gameState.events = [];
            }

            // Check for winner
            if (state.winner) {
                this.endGame(gameId, state.winner);
                clearInterval(interval);
            }
        }, 1000 / 30); // 30 FPS
    }

    handleInput(userId, input) {
        const gameId = this.playerToGame.get(userId);
        if (!gameId) return;

        const game = this.games.get(gameId);
        if (game) {
            game.handleInput(userId, input);
        }
    }

    /**
     * 结束对局并结算奖励与惩罚
     * @param {string} gameId 对局ID
     * @param {number|string} winnerId 胜者用户ID
     */
    endGame(gameId, winnerId) {
        const game = this.games.get(gameId);
        if (!game) return;

        const loserId = Object.keys(game.gameState.players).find(id => id !== String(winnerId));

        // Update currency and XP
        if (!String(winnerId).startsWith('bot_')) {
            const winReward = 8;
            const xpReward = 40;
            const winnerUser = userOps.findById(Number(winnerId));
            const isAdmin = winnerUser?.username === '管理员';
            const bonusCoins = isAdmin ? 10000 : 0;
            const bonusXP = isAdmin ? 1000000 : 0;
            userOps.updateCurrency(winnerId, winReward + bonusCoins);
            userOps.updateXP(winnerId, xpReward + bonusXP);

            if (game.player1.socket && game.player1.id === winnerId) {
                game.player1.socket.emit('game_end', {
                    winner: true,
                    currencyGain: winReward + bonusCoins,
                    xpGain: xpReward + bonusXP
                });
            } else if (game.player2.socket && game.player2.id === winnerId) {
                game.player2.socket.emit('game_end', {
                    winner: true,
                    currencyGain: winReward + bonusCoins,
                    xpGain: xpReward + bonusXP
                });
            }
        }

        if (!String(loserId).startsWith('bot_')) {
            // 失败固定扣除 2 金币；以当前余额为上限，避免出现负数
            const lossAmount = 2;
            const loser = userOps.findById(Number(loserId));
            const current = Math.max(loser?.currency || 0, 0);
            const actualLoss = Math.min(lossAmount, current);
            userOps.updateCurrency(loserId, -actualLoss);
            userOps.updateXP(Number(loserId), 20);

            const payload = { winner: false, currencyLoss: actualLoss, xpGain: 20 };
            if (game.player1.socket && game.player1.id === loserId) {
                game.player1.socket.emit('game_end', payload);
            } else if (game.player2.socket && game.player2.id === loserId) {
                game.player2.socket.emit('game_end', payload);
            }
        }

        // Cleanup
        this.playerToGame.delete(game.player1.id);
        this.playerToGame.delete(game.player2.id);
        this.games.delete(gameId);
    }

    removeFromQueue(userId) {
        const index = this.queue.findIndex(p => p.userId === userId);
        if (index !== -1) {
            this.queue.splice(index, 1);
        }
    }
}

module.exports = { Matchmaker };
