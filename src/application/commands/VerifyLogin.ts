import type { ChallengeStore } from '../ports/ChallengeStore.js';
import type { Clock } from '../ports/Clock.js';
import type { LoginAttemptQueries } from '../ports/LoginAttemptQueries.js';
import type { SessionStore } from '../ports/SessionStore.js';
import type { UserRepository } from '../ports/UserRepository.js';
import type { TokenGenerator } from '../ports/TokenGenerator.js';

export interface VerifyLoginInput {
  challengeId: string;
  code: string;
}

export class VerifyLogin {
  constructor(
    private readonly challenges: ChallengeStore,
    private readonly sessions: SessionStore,
    private readonly users: UserRepository,
    private readonly attempts: LoginAttemptQueries,
    private readonly clock: Clock,
    private readonly tokenGenerator: TokenGenerator,
    private readonly sessionTtlSeconds = 1800,
  ) {}

  async execute(input: VerifyLoginInput): Promise<{ token: string; expiresIn: number }> {
    const result = await this.challenges.consume(input.challengeId, input.code, 5);
    if (result.status === 'BLOCKED') {
      await this.attempts.add({ email: '', status: 'BLOCKED', occurredAt: new Date(this.clock.now()).toISOString() });
      throw Object.assign(new Error('Muitas tentativas'), { status: 429 });
    }
    if (result.status === 'INVALID_CODE') {
      await this.attempts.add({ email: '', status: 'INVALID_CODE', occurredAt: new Date(this.clock.now()).toISOString() });
      throw Object.assign(new Error('Código inválido'), { status: 401 });
    }
    if (result.status === 'EXPIRED') {
      await this.attempts.add({ email: '', status: 'EXPIRED', occurredAt: new Date(this.clock.now()).toISOString() });
      throw Object.assign(new Error('Desafio inválido'), { status: 401 });
    }

    const user = await this.users.findByEmail(result.challenge.email);
    if (!user) throw Object.assign(new Error('Desafio inválido'), { status: 401 });
    const token = this.tokenGenerator.generate();
    const ttl = this.sessionTtlSeconds;
    await this.sessions.create(token, { name: user.name, email: user.email }, ttl);
    await this.attempts.add({ email: user.email, status: 'SUCCESS', occurredAt: new Date(this.clock.now()).toISOString() });
    return { token, expiresIn: ttl };
  }
}
