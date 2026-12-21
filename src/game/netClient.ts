import { ClientMessage, ServerMessage } from '../shared/types';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private url: string;
  private onMessage: (msg: ServerMessage) => void;
  private onStatus: (status: ConnectionStatus, error?: string) => void;
  private heartbeatTimer = 0;
  private reconnectTimer = 0;
  private shouldReconnect = false;
  private lastRoomCode: string | null = null;
  private token: string;

  constructor(
    token: string,
    onMessage: (msg: ServerMessage) => void,
    onStatus: (status: ConnectionStatus, error?: string) => void,
  ) {
    this.token = token;
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.url = `${proto}//${window.location.host}/ws`;
  }

  public setRoomCode(code: string | null): void {
    this.lastRoomCode = code;
  }

  public connect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    this.shouldReconnect = true;
    this.onStatus('connecting');

    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        const ws = new WebSocket(this.url);
        this.ws = ws;

        const timeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            ws.close();
            this.onStatus('error', 'Connection timed out.');
            reject(new Error('Connection timed out'));
          }
        }, 6500);

        ws.onopen = () => {
          clearTimeout(timeout);
          this.onStatus('connected');
          this.startHeartbeat();
          if (this.lastRoomCode) {
            this.send({ type: 'reconnect', code: this.lastRoomCode, token: this.token });
          }
          if (!settled) {
            settled = true;
            resolve();
          }
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as ServerMessage;
            this.onMessage(msg);
          } catch {
            // ignore malformed frame
          }
        };

        ws.onerror = () => {
          if (!settled) {
            settled = true;
            clearTimeout(timeout);
            this.onStatus('error', 'Unable to reach multiplayer server.');
            reject(new Error('WebSocket error'));
          }
        };

        ws.onclose = () => {
          this.stopHeartbeat();
          if (this.shouldReconnect && this.lastRoomCode) {
            this.onStatus('reconnecting');
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = window.setTimeout(() => {
              void this.connect().catch(() => {});
            }, 2200);
          } else if (settled) {
            this.onStatus('idle');
          }
        };
      } catch (err) {
        this.onStatus('error', 'WebSocket unavailable.');
        reject(err);
      }
    });
  }

  public send(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  public disconnect(): void {
    this.shouldReconnect = false;
    this.lastRoomCode = null;
    clearTimeout(this.reconnectTimer);
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.onStatus('idle');
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: 'heartbeat', ts: Date.now() });
    }, 10000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = 0;
    }
  }
}
