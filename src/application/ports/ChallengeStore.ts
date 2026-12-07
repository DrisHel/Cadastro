export interface LoginChallenge {
  email: string;
  code: string;
  expiresAt: number;
}

export type ChallengeConsumption =
  | { status: 'SUCCESS'; challenge: LoginChallenge }
  | { status: 'INVALID_CODE' }
  | { status: 'EXPIRED' }
  | { status: 'BLOCKED' };

export interface ChallengeStore {
  save(challengeId: string, challenge: LoginChallenge, ttlSeconds: number): Promise<void>;
  consume(challengeId: string, code: string, maxAttempts: number): Promise<ChallengeConsumption>;
}
