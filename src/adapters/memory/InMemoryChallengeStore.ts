import type { ChallengeConsumption, ChallengeStore, LoginChallenge } from '../../application/ports/ChallengeStore.js';
import type { Clock } from '../../application/ports/Clock.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemoryChallengeStore implements ChallengeStore {
  constructor(private readonly db: InMemoryDatabase, private readonly clock: Clock) {}

  async save(id: string, challenge: LoginChallenge, _ttlSeconds: number): Promise<void> {
    this.db.challenges.set(id, challenge);
    this.db.challengeAttempts.set(id, 0);
  }

  async consume(id: string, code: string, maxAttempts: number): Promise<ChallengeConsumption> {
    const challenge = this.db.challenges.get(id);
    if (!challenge) return { status: 'EXPIRED' };
    if (challenge.expiresAt <= this.clock.now()) {
      this.db.challenges.delete(id);
      this.db.challengeAttempts.delete(id);
      return { status: 'EXPIRED' };
    }
    if (challenge.code !== code) {
      const attempts = (this.db.challengeAttempts.get(id) ?? 0) + 1;
      this.db.challengeAttempts.set(id, attempts);
      if (attempts > maxAttempts) {
        this.db.challenges.delete(id);
        this.db.challengeAttempts.delete(id);
        return { status: 'BLOCKED' };
      }
      return { status: 'INVALID_CODE' };
    }
    this.db.challenges.delete(id);
    this.db.challengeAttempts.delete(id);
    return { status: 'SUCCESS', challenge };
  }
}
