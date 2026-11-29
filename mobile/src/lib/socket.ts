import { io, type Socket } from 'socket.io-client';
import { API_URL } from './api';

let socket: Socket | null = null;

export function connectSocket(token: string) {
  socket?.disconnect();
  socket = io(API_URL, { auth: { token }, transports: ['websocket'] });
  return socket;
}

export function getSocket() {
  return socket;
}

/** Tạm ngắt khi app chạy nền. Giữ nguyên socket nên các màn đang lắng nghe không phải đăng ký lại. */
export function pauseSocket() {
  socket?.disconnect();
}

export function resumeSocket() {
  socket?.connect();
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
