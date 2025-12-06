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
    '#FFC0CB', '#A52A2A',
    'gradient-blue-purple',
    'gradient-gold-white'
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
                {/**
                 * 公告栏：操作指南
                 */}
                {Announcement()}
                <div className="panel">
                    <h2>🎨 皮肤商店</h2>
                    <p style={{ opacity: 0.8, marginBottom: 10 }}>普通皮肤 50 金币，特殊皮肤价格不同</p>
                    <div className="skin-grid">
                        {AVAILABLE_SKINS.map(color => {
                            const owned = userData.skins.includes(color);
                            const selected = userData.selectedSkin === color;
                            const price = color === 'gradient-gold-white' ? 168 : (color === 'gradient-blue-purple' ? 100 : 50);

                            return (
                                <div
                                    key={color}
                                    className={`skin-item ${selected ? 'selected' : ''} ${!owned ? 'locked' : ''}`}
                                    style={color === 'gradient-blue-purple' ? {
                                        backgroundImage: 'linear-gradient(45deg, #4B7EFF, #9B4BFF)'
                                    } : color === 'gradient-gold-white' ? {
                                        backgroundImage: 'linear-gradient(45deg, #FFD700, #FFFFFF)'
                                    } : { backgroundColor: color }}
                                    onClick={() => owned ? handleSelectSkin(color) : handleBuySkin(color)}
                                >
                                    {!owned && <div className="skin-price">🔒 {price}</div>}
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
                        borderRadius: 12,
                        margin: '20px auto',
                        boxShadow: '0 6px 20px rgba(0,0,0,0.3)',
                        ...(userData.selectedSkin === 'gradient-blue-purple'
                            ? { backgroundImage: 'linear-gradient(45deg, #4B7EFF, #9B4BFF)' }
                            : userData.selectedSkin === 'gradient-gold-white'
                            ? { backgroundImage: 'linear-gradient(45deg, #FFD700, #FFFFFF)' }
                            : { backgroundColor: userData.selectedSkin })
                    }} />

                    <button className="btn play-button" onClick={handlePlayClick}>
                        🎮 开始匹配
                    </button>

                    <div style={{ marginTop: 20, opacity: 0.7, fontSize: '0.9rem' }}>
                        <p>• 胜利: 获得 8 金币 和 40 经验</p>
                        <p>• 失败: 固定失去 2 金币（最低不低于 0），并获得 20 经验</p>
                        <p>• 5秒内未匹配到玩家将与AI对战</p>
                    </div>
                </div>

                <div className="panel">
                    <h2>📈 升级系统</h2>
                    <p style={{ opacity: 0.8 }}>每 300 经验升一级</p>
                    <div style={{ display: 'flex', gap: 20, justifyContent: 'center', marginTop: 15 }}>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>攻击加成</h3>
                            <p>+{Math.max(0, (userData.level - 1) * 8)}</p>
                        </div>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>生命上限</h3>
                            <p>{10000 + Math.max(0, (userData.level - 1) * 80)}</p>
                        </div>
                        <div className="stat-card" style={{ minWidth: 180 }}>
                            <h3>移动速度加成</h3>
                            <p>+{Math.max(0, (userData.level - 1) * 10)}</p>
                        </div>
                    </div>
                    <p style={{ marginTop: 10, textAlign: 'center', opacity: 0.8 }}>
                        距离下一级还需：{300 - (userData.xp % 300)} 经验
                    </p>
                </div>
            </div>
        </div >
    );
}

/**
 * 公告栏：提供键位与基础操作说明
 */
function Announcement() {
    return (
        <div className="panel" style={{ marginBottom: 20 }}>
            <h2>📢 公告栏</h2>
            <div style={{ opacity: 0.85, marginTop: 8, lineHeight: 1.7 }}>
                <p>• 移动：← → 或 A / D</p>
                <p>• 冲刺（原跳跃）：↑ / W / 空格（4 秒冷却，1.5 秒无敌）</p>
                <p>• 攻击：J 或 Enter</p>
                <p>• 防御：K 或 Shift</p>
                <p>• 移动端：底部按钮支持左右/冲刺/攻击/防御</p>
                <p>• 匹配：点击“开始匹配”，5 秒无人则将与人机对战</p>
                <p>• 结算：胜利 +8 金币 +40 经验；失败 -5 金币 +20 经验</p>
            </div>
        </div>
    );
}
