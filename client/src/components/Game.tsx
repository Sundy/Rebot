import { useEffect, useRef, useState } from 'react';
import { getSocket } from '../socket';

interface GameProps {
    userId: number;
    onGameEnd: () => void;
}

export default function Game({ userId, onGameEnd }: GameProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [gameState, setGameState] = useState<any>(null);
    const [gameResult, setGameResult] = useState<any>(null);
    const [playerId, setPlayerId] = useState<string>('');
    const [opponentId, setOpponentId] = useState<string>('');
    const [isBotOpponent, setIsBotOpponent] = useState<boolean>(false);
    const keysPressed = useRef<Set<string>>(new Set());
    const audioContextRef = useRef<AudioContext | null>(null);
    const particlesRef = useRef<Array<{x:number;y:number;vx:number;vy:number;life:number;color:string}>>([]);
    const screenShakeRef = useRef<number>(0);
    const endedRef = useRef<boolean>(false);

    // Initialize audio context
    useEffect(() => {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        return () => {
            audioContextRef.current?.close();
        };
    }, []);

    useEffect(() => {
        const socket = getSocket();
        if (!socket) return;

        socket.on('game_start', (data) => {
            console.log('Game started:', data);
            setPlayerId(data.playerId.toString());
            setOpponentId(data.opponentId.toString());
            setIsBotOpponent(!!data.isBot);
        });

        socket.on('game_update', (state) => {
            // Play effects only for events affecting current player
            if (state.events && state.events.length > 0) {
                state.events.forEach((event: any) => {
                    if (event.playerId.toString() === userId.toString()) {
                        if (event.eventType === 'hit') {
                            playHitSound();
                            screenShakeRef.current = 10;
                            spawnParticlesAtPlayer(state, event.playerId, '#FFD700', 'hit');
                        } else if (event.eventType === 'defended') {
                            playDefendSound();
                            spawnParticlesAtPlayer(state, event.playerId, '#00FFFF', 'defended');
                        } else if (event.eventType === 'evaded') {
                            spawnParticlesAtPlayer(state, event.playerId, '#FFFFFF', 'evaded');
                        } else if (event.eventType === 'dash') {
                            spawnDashParticlesAtPlayer(state, event.playerId, event.payload);
                        }
                    }
                });
            }
            setGameState(state);
            // Fallback: 如服务器广播 winner 但未收到 game_end，则保证回到大厅
            if (!endedRef.current && state.winner) {
                const win = state.winner.toString();
                if (win !== playerId) {
                    endedRef.current = true;
                    onGameEnd();
                }
            }
        });

        /**
         * 服务器结束事件处理：自动返回大厅，无需重新登录
         * @param result 服务器结算结果
         */
        /**
         * 服务器结束事件处理：自动返回大厅，无需重新登录
         */
        const handleServerGameEnd = (result: any) => {
            endedRef.current = true;
            setGameResult(result);
            onGameEnd();
        };

        socket.on('game_end', handleServerGameEnd);

        return () => {
            socket.off('game_start');
            socket.off('game_update');
            socket.off('game_end', handleServerGameEnd);
        };
    }, [userId, onGameEnd]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            keysPressed.current.add(e.key);
            sendInput();
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            keysPressed.current.delete(e.key);
            sendInput();
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, []);

    const sendInput = () => {
        const socket = getSocket();
        if (!socket) return;

        const input = {
            left: keysPressed.current.has('ArrowLeft') || keysPressed.current.has('a'),
            right: keysPressed.current.has('ArrowRight') || keysPressed.current.has('d'),
            jump: keysPressed.current.has('ArrowUp') || keysPressed.current.has('w') || keysPressed.current.has(' '),
            attack: keysPressed.current.has('j') || keysPressed.current.has('Enter'),
            defend: keysPressed.current.has('k') || keysPressed.current.has('Shift')
        };

        socket.emit('player_input', input);
    };

    // Sound effect functions
    /**
     * 攻击命中音效（短促低频击打）
     */
    const playHitSound = () => {
        if (!audioContextRef.current) return;
        const ctx = audioContextRef.current;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        // Softer, more pleasant hit sound
        oscillator.frequency.value = 150;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.15, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.08);

        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.08);
    };

    /**
     * 防御音效（高频护盾提示）
     */
    const playDefendSound = () => {
        if (!audioContextRef.current) return;
        const ctx = audioContextRef.current;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        // Pleasant shield sound
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);

        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + 0.12);
    };

    /**
     * 在指定玩家位置生成粒子效果
     */
    /**
     * 在玩家位置生成事件粒子（命中/防御/闪避）
     */
    const spawnParticlesAtPlayer = (state: any, pid: string, color: string, eventType?: string) => {
        const p = state.players[pid];
        if (!p) return;
        const isBluePurpleGrad = p.color === 'gradient-blue-purple';
        const isGoldWhiteGrad = p.color === 'gradient-gold-white';
        const baseCount = 12;
        const count = isGoldWhiteGrad && eventType === 'hit' ? 48 : baseCount;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (isGoldWhiteGrad && eventType === 'hit')
                ? 140 + Math.random() * 200
                : 80 + Math.random() * 140;
            const chosenColor = isBluePurpleGrad
                ? (Math.random() < 0.5 ? '#4B7EFF' : '#9B4BFF')
                : isGoldWhiteGrad
                ? (Math.random() < 0.5 ? '#FFD700' : '#FFFFFF')
                : color;
            particlesRef.current.push({
                x: p.x,
                y: p.y - 15,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: (isGoldWhiteGrad && eventType === 'hit')
                    ? 500 + Math.random() * 400
                    : 350 + Math.random() * 300,
                color: chosenColor
            });
        }
    };

    /**
     * 向前位移（冲刺）粒子特效：金色圣光轨迹
     * @param payload 可选的路径信息 { fromX, toX, y }
     */
    const spawnDashParticlesAtPlayer = (state: any, pid: string, payload?: { fromX: number; toX: number; y: number }) => {
        const p = state.players[pid];
        if (!p) return;
        const isGoldWhiteGrad = p.color === 'gradient-gold-white';
        const count = isGoldWhiteGrad ? 40 : 20;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 120 + Math.random() * 180;
            const chosenColor = isGoldWhiteGrad
                ? (Math.random() < 0.6 ? '#FFD700' : '#FFFFFF')
                : '#CCCCCC';
            particlesRef.current.push({
                x: p.x,
                y: p.y - 15,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 450 + Math.random() * 300,
                color: chosenColor
            });
        }

        // 轨迹：沿位移路径生成连续金白粒子
        if (payload && isGoldWhiteGrad) {
            const steps = 20;
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                const x = payload.fromX + (payload.toX - payload.fromX) * t;
                const y = (payload.y || p.y) - 15;
                const baseSpeed = 40 + Math.random() * 60;
                const c = Math.random() < 0.7 ? '#FFD700' : '#FFF2CC';
                particlesRef.current.push({
                    x,
                    y,
                    vx: (Math.random() - 0.5) * baseSpeed,
                    vy: (Math.random() - 0.5) * baseSpeed,
                    life: 500 + Math.random() * 500,
                    color: c
                });
            }
        }
    };

    /**
     * 更新并绘制粒子与屏幕震动
     */
    const updateAndDrawEffects = (ctx: CanvasRenderingContext2D, dt: number) => {
        if (screenShakeRef.current > 0) {
            const mag = Math.min(6, screenShakeRef.current);
            ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
            screenShakeRef.current -= 1;
        }

        const particles = particlesRef.current;
        for (let i = particles.length - 1; i >= 0; i--) {
            const pr = particles[i];
            pr.x += pr.vx * dt;
            pr.y += pr.vy * dt;
            pr.vx *= 0.96;
            pr.vy *= 0.96;
            pr.life -= dt * 1000;
            if (pr.life <= 0) {
                particles.splice(i, 1);
                continue;
            }
            const alpha = Math.max(0, Math.min(1, pr.life / 400));
            ctx.fillStyle = pr.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 3, 0, Math.PI * 2);
            ctx.fill();
        }
    };

    /**
     * 绘制更炫的攻击特效（斩击弧线与光效）
     */
    const drawAttackEffects = (ctx: CanvasRenderingContext2D, player: any) => {
        const handX = player.x + (player.vx * 0.02);
        const handY = player.y - 15;

        const dir = player.facing;
        const startX = handX + 30 * dir;
        const startY = handY;

        // 根据方向调整角度基准
        const baseAngle = dir === 1 ? 0 : Math.PI;
        const arcStart = baseAngle - Math.PI / 6;
        const arcEnd = baseAngle + Math.PI / 6;
        const arcStart2 = baseAngle - Math.PI / 7;
        const arcEnd2 = baseAngle + Math.PI / 7;

        const grad = ctx.createRadialGradient(startX, startY, 5, startX, startY, 60);
        if (player.color === 'gradient-blue-purple') {
            grad.addColorStop(0, '#4B7EFF');
            grad.addColorStop(0.4, '#7A5BFF');
            grad.addColorStop(1, '#9B4BFF00');
        } else if (player.color === 'gradient-gold-white') {
            grad.addColorStop(0, '#FFD700');
            grad.addColorStop(0.4, '#FFF2CC');
            grad.addColorStop(1, '#FFFFFF00');
        } else {
            grad.addColorStop(0, player.color + 'ff');
            grad.addColorStop(0.4, player.color + '88');
            grad.addColorStop(1, '#ffffff00');
        }

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.arc(startX, startY, 60, arcStart, arcEnd);
        ctx.fill();

        if (player.color === 'gradient-blue-purple') {
            const strokeGrad = ctx.createLinearGradient(startX - 30 * dir, startY, startX + 30 * dir, startY);
            strokeGrad.addColorStop(0, '#4B7EFF');
            strokeGrad.addColorStop(1, '#9B4BFF');
            ctx.strokeStyle = strokeGrad;
        } else if (player.color === 'gradient-gold-white') {
            const strokeGrad = ctx.createLinearGradient(startX - 30 * dir, startY, startX + 30 * dir, startY);
            strokeGrad.addColorStop(0, '#FFD700');
            strokeGrad.addColorStop(1, '#FFFFFF');
            ctx.strokeStyle = strokeGrad;
        } else {
            ctx.strokeStyle = player.color;
        }
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(startX, startY, 55, arcStart2, arcEnd2);
        ctx.stroke();
        ctx.restore();

        for (let i = 0; i < 6; i++) {
            ctx.save();
            ctx.globalAlpha = 0.35 - i * 0.05;
            if (player.color === 'gradient-blue-purple') {
                const lineGrad = ctx.createLinearGradient(startX - 30 * dir, startY, startX + 30 * dir, startY);
                lineGrad.addColorStop(0, '#4B7EFF');
                lineGrad.addColorStop(1, '#9B4BFF');
                ctx.strokeStyle = lineGrad;
            } else if (player.color === 'gradient-gold-white') {
                const lineGrad = ctx.createLinearGradient(startX - 30 * dir, startY, startX + 30 * dir, startY);
                lineGrad.addColorStop(0, '#FFD700');
                lineGrad.addColorStop(1, '#FFFFFF');
                ctx.strokeStyle = lineGrad;
            } else {
                ctx.strokeStyle = player.color;
            }
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(startX - i * 8 * dir, startY - 2);
            ctx.lineTo(startX - i * 8 * dir + 25 * dir, startY - 2);
            ctx.stroke();
            ctx.restore();
        }
    };

    const handleMobileInput = (action: string, pressed: boolean) => {
        if (pressed) {
            keysPressed.current.add(action);
        } else {
            keysPressed.current.delete(action);
        }
        sendInput();
    };

    useEffect(() => {
        if (!gameState || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dt = 1 / 60;
        ctx.fillStyle = '#0a0a0f';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        updateAndDrawEffects(ctx, dt);

        // Draw ground
        ctx.fillStyle = '#16213e';
        ctx.fillRect(0, 450, 800, 50);

        // Draw players
        Object.entries(gameState.players).forEach(([, player]: [string, any]) => {
            // Body
            if (player.color === 'gradient-blue-purple') {
                const bodyGrad = ctx.createLinearGradient(player.x - 20, player.y - 40, player.x + 20, player.y - 40);
                bodyGrad.addColorStop(0, '#4B7EFF');
                bodyGrad.addColorStop(1, '#9B4BFF');
                ctx.strokeStyle = bodyGrad;
            } else if (player.color === 'gradient-gold-white') {
                const bodyGrad = ctx.createLinearGradient(player.x - 20, player.y - 40, player.x + 20, player.y - 40);
                bodyGrad.addColorStop(0, '#FFD700');
                bodyGrad.addColorStop(1, '#FFFFFF');
                ctx.strokeStyle = bodyGrad;
            } else {
                ctx.strokeStyle = player.color;
            }
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';

            // Dynamic animation variables
            const time = Date.now() / 200;
            const bob = Math.sin(time) * 2;
            const runAnim = Math.abs(player.vx) > 0 ? Math.sin(time * 3) * 10 : 0;

            // Head (with bobbing)
            ctx.beginPath();
            ctx.arc(player.x, player.y - 40 + bob, 15, 0, Math.PI * 2);
            ctx.stroke();

            // Body (leans when moving)
            const lean = player.vx * 0.02;
            ctx.beginPath();
            ctx.moveTo(player.x, player.y - 25 + bob);
            ctx.lineTo(player.x + lean, player.y + 10 + bob);
            ctx.stroke();

            // Arms
            let armAngle = Math.PI / 4;
            let armLength = 25;
            let armX = player.x + lean;
            let armY = player.y - 15 + bob;

            if (player.isAttacking) {
                // Exaggerated punch
                armAngle = 0; // Horizontal punch
                armLength = 50; // Stretch arm
            } else if (player.isDefending) {
                // Guard position
                armAngle = -Math.PI / 2; // Arms up
                armLength = 20;
                armX -= 10 * player.facing;
            }

            // Front Arm (Punching/Guarding)
            ctx.beginPath();
            ctx.moveTo(armX, armY);
            ctx.lineTo(
                armX + Math.cos(armAngle) * armLength * player.facing,
                armY + Math.sin(armAngle) * armLength
            );
            ctx.stroke();

            // Back Arm
            ctx.beginPath();
            ctx.moveTo(armX, armY);
            ctx.lineTo(
                armX - Math.cos(Math.PI / 4) * 20 * player.facing,
                armY + Math.sin(Math.PI / 4) * 20
            );
            ctx.stroke();

            // Legs (running animation)
            ctx.beginPath();
            ctx.moveTo(player.x + lean, player.y + 10 + bob);
            ctx.lineTo(player.x - 10 + runAnim, player.y + 35);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(player.x + lean, player.y + 10 + bob);
            ctx.lineTo(player.x + 10 - runAnim, player.y + 35);
            ctx.stroke();

            // Attack effect (Shockwave)
            if (player.isAttacking) {
                drawAttackEffects(ctx, player);
            }

            // Defense shield
            if (player.isDefending) {
                ctx.strokeStyle = '#00FFFF';
                ctx.lineWidth = 3;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.arc(player.x, player.y - 10, 45, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Shield glow
                ctx.fillStyle = '#00FFFF20';
                ctx.beginPath();
                ctx.arc(player.x, player.y - 10, 45, 0, Math.PI * 2);
                ctx.fill();
            }
        });
    }, [gameState]);

    if (!gameState) {
        return (
            <div className="game-container">
                <h1>等待匹配...</h1>
            </div>
        );
    }

    const playerHealth = gameState.players[playerId]?.health || 0;
    const opponentHealth = gameState.players[opponentId]?.health || 0;
    const playerMax = gameState.players[playerId]?.maxHealth || 800;
    const opponentMax = gameState.players[opponentId]?.maxHealth || 800;
    const playerPct = Math.max(0, Math.min(100, (playerHealth / playerMax) * 100));
    const opponentPct = Math.max(0, Math.min(100, (opponentHealth / opponentMax) * 100));

    return (
        <div className="game-container">
            <div className="game-hud">
                <div className="health-bar">
                    <div className="health-fill" style={{ width: `${playerPct}%` }}></div>
                    <div className="health-text">你: {playerHealth}</div>
                </div>
                <div className="health-bar">
                    <div className="health-fill" style={{ width: `${opponentPct}%` }}></div>
                    <div className="health-text">对手: {isBotOpponent ? '人机' : opponentId} {opponentHealth}</div>
                </div>
            </div>

            <canvas
                ref={canvasRef}
                width={800}
                height={500}
                className="game-canvas"
            />

            <div className="mobile-controls">
                <button
                    className="control-btn"
                    onTouchStart={() => handleMobileInput('ArrowLeft', true)}
                    onTouchEnd={() => handleMobileInput('ArrowLeft', false)}
                >
                    ←
                </button>
                <button
                    className="control-btn"
                    onTouchStart={() => handleMobileInput('ArrowRight', true)}
                    onTouchEnd={() => handleMobileInput('ArrowRight', false)}
                >
                    →
                </button>
                <button
                    className="control-btn"
                    onTouchStart={() => handleMobileInput('ArrowUp', true)}
                    onTouchEnd={() => handleMobileInput('ArrowUp', false)}
                >
                    ↑
                </button>
                <button
                    className="control-btn"
                    onTouchStart={() => handleMobileInput('j', true)}
                    onTouchEnd={() => handleMobileInput('j', false)}
                >
                    ⚔️
                </button>
                <button
                    className="control-btn"
                    onTouchStart={() => handleMobileInput('k', true)}
                    onTouchEnd={() => handleMobileInput('k', false)}
                >
                    🛡️
                </button>
            </div>

            {gameResult && (
                <div className={`game-result ${gameResult.winner ? 'win' : 'lose'}`}>
                    <h2>{gameResult.winner ? '🎉 胜利!' : '😢 失败'}</h2>
                    <div style={{ margin: '20px 0', fontSize: '1.2rem' }}>
                        {gameResult.winner ? (
                            <>
                                <p>💰 获得金币: <span style={{ color: '#FFD700', fontWeight: 'bold' }}>+{gameResult.currencyGain}</span></p>
                                <p>✨ 获得经验: <span style={{ color: '#00FFFF', fontWeight: 'bold' }}>+{gameResult.xpGain}</span></p>
                            </>
                        ) : (
                            <p>💸 失去金币: <span style={{ color: '#FF6B6B', fontWeight: 'bold' }}>-{gameResult.currencyLoss}</span></p>
                        )}
                    </div>

                    <div style={{ display: 'flex', gap: '15px', justifyContent: 'center', marginTop: '30px' }}>
                        <button
                            className="btn"
                            onClick={onGameEnd}
                            style={{ width: 'auto', padding: '12px 30px' }}
                        >
                            返回大厅
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
