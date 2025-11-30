import { useState, useEffect } from 'react';
import AuthForm from './components/AuthForm';
import Lobby from './components/Lobby';
import Game from './components/Game';
import { connectSocket, disconnectSocket } from './socket';
import './index.css';

type Screen = 'auth' | 'lobby' | 'game';

function App() {
  const [screen, setScreen] = useState<Screen>('auth');
  const [userId, setUserId] = useState<number | null>(null);

  /**
   * 初始化会话：如存在本地会话则自动连接 Socket 并进入大厅
   */
  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUserId = localStorage.getItem('userId');

    if (token && storedUserId) {
      connectSocket(token);
      setUserId(parseInt(storedUserId));
      setScreen('lobby');
    }
  }, []);

  const handleAuth = (id: number) => {
    setUserId(id);
    setScreen('lobby');
  };

  const handleStartGame = () => {
    setScreen('game');
  };

  const handleGameEnd = () => {
    setScreen('lobby');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userId');
    disconnectSocket();
    setUserId(null);
    setScreen('auth');
  };

  return (
    <>
      {screen === 'auth' && <AuthForm onAuth={handleAuth} />}
      {screen === 'lobby' && userId && <Lobby userId={userId} onStartGame={handleStartGame} onLogout={handleLogout} />}
      {screen === 'game' && userId && <Game userId={userId} onGameEnd={handleGameEnd} />}
    </>
  );
}

export default App;
