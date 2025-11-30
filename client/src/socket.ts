import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function connectSocket(token: string) {
    socket = io('http://localhost:3001');

    socket.on('connect', () => {
        console.log('Connected to server');
        socket?.emit('authenticate', token);
    });

    return socket;
}

export function getSocket() {
    return socket;
}

export function disconnectSocket() {
    if (socket) {
        socket.disconnect();
        socket = null;
    }
}
