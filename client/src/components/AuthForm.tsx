import { useState } from 'react';
import { login, register } from '../api';
import { connectSocket } from '../socket';

interface AuthFormProps {
    onAuth: (userId: number) => void;
}

export default function AuthForm({ onAuth }: AuthFormProps) {
    const [isLogin, setIsLogin] = useState(true);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        try {
            const result = isLogin
                ? await login(username, password)
                : await register(username, password);

            if (result.success) {
                localStorage.setItem('token', result.token);
                localStorage.setItem('userId', result.userId.toString());
                connectSocket(result.token);
                onAuth(result.userId);
            } else {
                setError(result.error);
            }
        } catch (err) {
            setError('连接服务器失败');
        }
    };

    return (
        <div className="auth-container">
            <form className="auth-form" onSubmit={handleSubmit}>
                <h1>🥊 火柴人乱斗</h1>

                {error && <div className="error">{error}</div>}

                <div className="form-group">
                    <label>用户名</label>
                    <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="输入用户名"
                        required
                    />
                </div>

                <div className="form-group">
                    <label>密码</label>
                    <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="输入密码"
                        required
                    />
                </div>

                <button type="submit" className="btn">
                    {isLogin ? '登录' : '注册'}
                </button>

                <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsLogin(!isLogin)}
                >
                    {isLogin ? '没有账号？注册' : '已有账号？登录'}
                </button>
            </form>
        </div>
    );
}
