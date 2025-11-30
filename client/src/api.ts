const API_URL = 'http://localhost:3001';

export async function register(username: string, password: string) {
    const response = await fetch(`${API_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    return response.json();
}

export async function login(username: string, password: string) {
    const response = await fetch(`${API_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
    });
    return response.json();
}

export async function getUser(userId: number) {
    const response = await fetch(`${API_URL}/api/user/${userId}`);
    return response.json();
}

export async function buySkin(userId: number, color: string) {
    const response = await fetch(`${API_URL}/api/buy-skin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, color })
    });
    return response.json();
}

export async function selectSkin(userId: number, color: string) {
    const response = await fetch(`${API_URL}/api/select-skin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, color })
    });
    return response.json();
}
