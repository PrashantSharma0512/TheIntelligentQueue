import { WebSocket, WebSocketServer } from 'ws';
import type { Server } from 'http';

export type QueueBroadcastEvent = {
  type: 'QUEUE_UPDATED' | 'RESOURCE_UPDATED' | 'DISRUPTION_TRIGGERED' | 'STEP_COMPLETED';
  message: string;
  timestamp: string;
};

class RealtimeBroadcaster {
  private wss: WebSocketServer | null = null;

  init(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          type: 'CONNECTED',
          message: 'Connected to Intelligent Queue live stream',
          timestamp: new Date().toISOString(),
        }),
      );
    });
  }

  broadcast(event: Omit<QueueBroadcastEvent, 'timestamp'>) {
    if (!this.wss) return;
    const payload = JSON.stringify({
      ...event,
      timestamp: new Date().toISOString(),
    });
    for (const client of this.wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }
}

export const broadcaster = new RealtimeBroadcaster();

