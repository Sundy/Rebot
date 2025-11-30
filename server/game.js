// Matchmaking and game logic
const { userOps } = require('./db');

class GameRoom {
    constructor(id, player1, player2, isBot = false) {
        this.id = id;
        this.player1 = player1;
        this.player2 = player2;
        this.isBot = isBot;
        this.gameState = {
            players: {
                [player1.id]: {
                    x: 200,
                    y: 400,
                    vx: 0,
                    vy: 0,
                    health: 100,
                    facing: 1,
                    isAttacking: false,
                    isDefending: false,
                    color: player1.color
                },
                [player2.id]: {
                    x: 600,
                    y: 400,
                    vx: 0,
                    vy: 0,
                    health: 100,
                    facing: -1,
                    isAttacking: false,
                    isDefending: false,
                    color: player2.color
                }
            },
            winner: null
        };
        this.lastUpdate = Date.now();
    }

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
                bot.vx = dx > 0 ? 150 : -150;
                bot.facing = dx > 0 ? 1 : -1;
            } else {
                bot.vx = 0;
                // Attack if close
                if (Math.abs(dx) < 80 && Math.random() < 0.05 && !bot.isAttacking) {
                    bot.isAttacking = true;
                    this.checkAttackHit(botId);
                    setTimeout(() => {
                        bot.isAttacking = false;
                    }, 200);
                }
            }
        }

        return this.gameState;
    }

    handleInput(playerId, input) {
        const player = this.gameState.players[playerId];
        if (!player) return;

        if (input.left) {
            player.vx = -200;
            player.facing = -1;
        } else if (input.right) {
            player.vx = 200;
            player.facing = 1;
        } else {
            player.vx = 0;
        }

        if (input.jump && player.y >= 400) {
            player.vy = -400;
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

    checkAttackHit(attackerId) {
        const attacker = this.gameState.players[attackerId];
        // Fix: Convert attackerId to string for comparison because Object.keys returns strings
        const targetId = Object.keys(this.gameState.players).find(id => id !== String(attackerId));
        const target = this.gameState.players[targetId];

        const distance = Math.abs(attacker.x - target.x);
        const attackRange = 80;

        if (distance < attackRange) {
            // Check if target is defending
            if (target.isDefending) {
                // Reduced damage when defending
                target.health -= 3;
                // Emit defense event
                this.emitGameEvent(targetId, 'defended');
            } else {
                // Full damage
                target.health -= 10;
                // Emit hit event
                this.emitGameEvent(targetId, 'hit');
            }

            if (target.health <= 0) {
                this.gameState.winner = attackerId;
            }
        }
    }

    emitGameEvent(playerId, eventType) {
        // Store event for broadcasting
        if (!this.gameState.events) {
            this.gameState.events = [];
        }
        this.gameState.events.push({ playerId, eventType, timestamp: Date.now() });
    }
}

class Matchmaker {
    constructor(io) {
        this.io = io;
        this.queue = [];
        this.games = new Map();
        this.playerToGame = new Map();
    }

    addToQueue(socket, userId, color) {
        // Check if already in queue
        if (this.queue.find(p => p.userId === userId)) {
            return;
        }

        this.queue.push({ socket, userId, color });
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
            { id: p1.userId, socket: p1.socket, color: p1.color },
            { id: p2.userId, socket: p2.socket, color: p2.color },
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
            { userId: botId, socket: null, color: '#0000FF' },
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
            const winReward = Math.floor(Math.random() * 30) + 20; // 20-50
            const xpReward = Math.floor(Math.random() * 30) + 20;
            userOps.updateCurrency(winnerId, winReward);
            userOps.updateXP(winnerId, xpReward);

            if (game.player1.socket && game.player1.id === winnerId) {
                game.player1.socket.emit('game_end', {
                    winner: true,
                    currencyGain: winReward,
                    xpGain: xpReward
                });
            } else if (game.player2.socket && game.player2.id === winnerId) {
                game.player2.socket.emit('game_end', {
                    winner: true,
                    currencyGain: winReward,
                    xpGain: xpReward
                });
            }
        }

        if (!String(loserId).startsWith('bot_')) {
            const lossAmount = Math.floor(Math.random() * 15) + 5; // 5-20
            userOps.updateCurrency(loserId, -lossAmount);

            if (game.player1.socket && game.player1.id === loserId) {
                game.player1.socket.emit('game_end', {
                    winner: false,
                    currencyLoss: lossAmount
                });
            } else if (game.player2.socket && game.player2.id === loserId) {
                game.player2.socket.emit('game_end', {
                    winner: false,
                    currencyLoss: lossAmount
                });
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
