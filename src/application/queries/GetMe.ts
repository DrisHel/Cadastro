import type { SessionStore } from '../ports/SessionStore.js';

export class GetMe {
  constructor(private readonly sessions: SessionStore) {}

  async execute(token: string): Promise<{ name: string; email: string }> {
    const session = await this.sessions.get(token);
    if (!session) throw Object.assign(new Error('Não autorizado'), { status: 401 });
    return session;
  }
}
