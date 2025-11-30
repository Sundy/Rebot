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
    const keysPressed = useRef<Set<string>>(new Set());
    const audioContextRef = useRef<AudioContext | null>(null);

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
        });

        socket.on('game_update', (state) => {
            // Play sound effects only for events affecting current player
            if (state.events && state.events.length > 0) {
                state.events.forEach((event: any) => {
                    // Only play sound if this event is for the current player (use userId)
                    if (event.playerId.toString() === userId.toString()) {
                        if (event.eventType === 'hit') {
                            playHitSound();
                        } else if (event.eventType === 'defended') {
                            playDefendSound();
                        }
                    }
                });
            }
            setGameState(state);
        });

        /**
         * 服务器结束事件处理：自动返回大厅，无需重新登录
         * @param result 服务器结算结果
         */
        const handleServerGameEnd = (result: any) => {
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

        // Clear canvas
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw ground
        ctx.fillStyle = '#16213e';
        ctx.fillRect(0, 450, 800, 50);

        // Draw players
        Object.entries(gameState.players).forEach(([, player]: [string, any]) => {
            // Body
            ctx.strokeStyle = player.color;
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
                ctx.fillStyle = player.color + '60';
                ctx.beginPath();
                // Cone shape shockwave
                ctx.moveTo(player.x + 30 * player.facing, player.y - 15);
                ctx.arc(player.x + 30 * player.facing, player.y - 15, 40, -Math.PI / 4, Math.PI / 4);
                ctx.fill();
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

    return (
        <div className="game-container">
            <div className="game-hud">
                <div className="health-bar">
                    <div className="health-fill" style={{ width: `${playerHealth}%` }}></div>
                    <div className="health-text">你: {playerHealth}</div>
                </div>
                <div className="health-bar">
                    <div className="health-fill" style={{ width: `${opponentHealth}%` }}></div>
                    <div className="health-text">对手: {opponentHealth}</div>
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
