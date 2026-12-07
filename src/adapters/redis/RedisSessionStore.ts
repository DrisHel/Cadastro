import { createClient, type RedisClientType } from 'redis';
import type { SessionData, SessionStore } from '../../application/ports/SessionStore.js';

export class RedisSessionStore implements SessionStore {
  private readonly client: RedisClientType;

  constructor(url: string) {
    this.client = createClient({ url });
  }

  async connect(): Promise<void> {
    if (!this.client.isOpen) await this.client.connect();
  }

  async create(token: string, session: SessionData, ttlSeconds: number): Promise<void> {
    await this.client.set(`session:${token}`, JSON.stringify(session), { expiration: { type: 'EX', value: ttlSeconds } });
  }

  async get(token: string): Promise<SessionData | undefined> {
    const raw = await this.client.get(`session:${token}`);
    return raw ? JSON.parse(raw) as SessionData : undefined;
  }

  async delete(token: string): Promise<void> {
    await this.client.del(`session:${token}`);
  }
}
