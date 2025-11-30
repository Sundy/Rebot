import { useState, useEffect } from 'react';
import { getUser, buySkin, selectSkin } from '../api';
import { getSocket, connectSocket } from '../socket';

interface LobbyProps {
    userId: number;
    onStartGame: () => void;
    onLogout: () => void;
}

const AVAILABLE_SKINS = [
    '#FF0000', '#00FF00', '#0000FF', '#FFFF00',
    '#FF00FF', '#00FFFF', '#FFA500', '#800080',
    '#FFC0CB', '#A52A2A'
];

export default function Lobby({ userId, onStartGame, onLogout }: LobbyProps) {
    const [userData, setUserData] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadUserData();
    }, [userId]);

    const loadUserData = async () => {
        const data = await getUser(userId);
        setUserData(data);
        setLoading(false);
    };

    const handleBuySkin = async (color: string) => {
        const result = await buySkin(userId, color);
        if (result.success) {
            loadUserData();
        } else {
            alert(result.error);
        }
    };

    const handleSelectSkin = async (color: string) => {
        if (!userData.skins.includes(color)) return;

        const result = await selectSkin(userId, color);
        if (result.success) {
            loadUserData();
        }
    };

    /**
     * 开始匹配：若断开则尝试自动重连并加入队列
     */
    const handlePlayClick = () => {
        const socket = getSocket();
        if (socket && socket.connected) {
            socket.emit('join_queue');
            onStartGame();
            return;
        }

        const token = localStorage.getItem('token');
        if (!token) {
            alert('会话失效，请重新登录');
            return;
        }

        const newSocket = connectSocket(token);
        newSocket.on('connect', () => {
            newSocket.emit('join_queue');
            onStartGame();
        });
        newSocket.on('connect_error', () => {
            alert('连接服务器失败，请稍后重试');
        });
    };

    if (loading) {
        return <div className="lobby"><h1>加载中...</h1></div>;
    }

    return (
        <div className="lobby">
            <div className="lobby-header">
                <h1>欢迎, {userData.username}!</h1>
                <div className="user-stats">
                    <div className="stat-card">
                        <h3>等级</h3>
                        <p>{userData.level}</p>
                    </div>
                    <div className="stat-card">
                        <h3>经验值</h3>
                        <p>{userData.xp}</p>
                    </div>
                    <div className="stat-card">
                        <h3>💰 金币</h3>
                        <p>{userData.currency}</p>
                    </div>
                </div>
                <button
                    className="btn btn-secondary"
                    style={{ marginTop: 20, width: 'auto', padding: '10px 20px' }}
                    onClick={onLogout}
                >
                    退出登录
                </button>
            </div>

            <div className="lobby-content">
                <div className="panel">
                    <h2>🎨 皮肤商店</h2>
                    <p style={{ opacity: 0.8, marginBottom: 10 }}>每个皮肤 50 金币</p>
                    <div className="skin-grid">
                        {AVAILABLE_SKINS.map(color => {
                            const owned = userData.skins.includes(color);
                            const selected = userData.selectedSkin === color;

                            return (
                                <div
                                    key={color}
                                    className={`skin-item ${selected ? 'selected' : ''} ${!owned ? 'locked' : ''}`}
                                    style={{ backgroundColor: color }}
                                    onClick={() => owned ? handleSelectSkin(color) : handleBuySkin(color)}
                                >
                                    {!owned && <div className="skin-price">🔒 50</div>}
                                    {selected && <div style={{
                                        position: 'absolute',
                                        top: '50%',
                                        left: '50%',
                                        transform: 'translate(-50%, -50%)',
                                        fontSize: '2rem'
                                    }}>✓</div>}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="panel">
                    <h2>⚔️ 开始战斗</h2>
                    <p style={{ opacity: 0.8, marginTop: 10 }}>
                        当前选择的皮肤:
                    </p>
                    <div style={{
                        width: 100,
                        height: 100,
                        backgroundColor: userData.selectedSkin,
                        borderRadius: 12,
                        margin: '20px auto',
                        boxShadow: '0 6px 20px rgba(0,0,0,0.3)'
                    }} />

                    <button className="btn play-button" onClick={handlePlayClick}>
                        🎮 开始匹配
                    </button>

                    <div style={{ marginTop: 20, opacity: 0.7, fontSize: '0.9rem' }}>
                        <p>• 胜利: 获得 1-3 金币 和 40 经验</p>
                        <p>• 失败: 固定失去 5 金币（最低不低于 0），并获得 20 经验</p>
                        <p>• 5秒内未匹配到玩家将与AI对战</p>
                    </div>
                </div>

                <div className="panel">
                    <h2>📈 升级系统</h2>
                    <p style={{ opacity: 0.8 }}>每 800 经验升一级</p>
                    <div style={{ display: 'flex', gap: 20, justifyContent: 'center', marginTop: 15 }}>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>攻击加成</h3>
                            <p>+{Math.max(0, (userData.level - 1) * 5)}</p>
                        </div>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>生命上限</h3>
                            <p>{800 + Math.max(0, (userData.level - 1) * 15)}</p>
                        </div>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>移动速度加成</h3>
                            <p>+{Math.max(0, (userData.level - 1) * 10)}</p>
                        </div>
                    </div>
                    <p style={{ marginTop: 10, textAlign: 'center', opacity: 0.8 }}>
                        距离下一级还需：{800 - (userData.xp % 800)} 经验
                    </p>
                </div>
            </div>
        </div >
    );
}
