import type { SessionData, SessionStore } from '../../application/ports/SessionStore.js';
import type { Clock } from '../../application/ports/Clock.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemorySessionStore implements SessionStore {
  constructor(private readonly db: InMemoryDatabase, private readonly clock: Clock) {}

  async create(token: string, session: SessionData, ttlSeconds: number): Promise<void> {
    this.db.sessions.set(token, { ...session, expiresAt: this.clock.now() + ttlSeconds * 1000 });
  }

  async get(token: string): Promise<SessionData | undefined> {
    const session = this.db.sessions.get(token);
    if (!session) return undefined;
    if (session.expiresAt <= this.clock.now()) {
      this.db.sessions.delete(token);
      return undefined;
    }
    return { name: session.name, email: session.email };
  }

  async delete(token: string): Promise<void> {
    this.db.sessions.delete(token);
  }
}
