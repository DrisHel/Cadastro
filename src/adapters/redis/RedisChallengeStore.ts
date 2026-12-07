import { createClient, type RedisClientType } from 'redis';
import type { ChallengeConsumption, ChallengeStore, LoginChallenge } from '../../application/ports/ChallengeStore.js';
import type { Clock } from '../../application/ports/Clock.js';

export class RedisChallengeStore implements ChallengeStore {
  private readonly client: RedisClientType;

  constructor(url: string, private readonly clock: Clock) {
    this.client = createClient({ url });
  }

  async connect(): Promise<void> {
    if (!this.client.isOpen) await this.client.connect();
  }

  async save(id: string, challenge: LoginChallenge, ttlSeconds: number): Promise<void> {
    await this.client.set(`2fa:${id}`, JSON.stringify(challenge), { expiration: { type: 'EX', value: ttlSeconds } });
  }

  async consume(id: string, code: string, maxAttempts: number): Promise<ChallengeConsumption> {
    const key = `2fa:${id}`;
    const attemptKey = `2fa_attempts:${id}`;
    const script = `
      local raw = redis.call('GET', KEYS[1])
      if not raw then return {'EXPIRED'} end
      local challenge = cjson.decode(raw)
      if challenge.code ~= ARGV[1] then
        local attempts = redis.call('INCR', KEYS[2])
        redis.call('EXPIRE', KEYS[2], 60)
        if attempts > tonumber(ARGV[2]) then
          redis.call('DEL', KEYS[1], KEYS[2])
          return {'BLOCKED'}
        end
        return {'INVALID_CODE'}
      end
      redis.call('DEL', KEYS[1])
      redis.call('DEL', KEYS[2])
      return {'SUCCESS', raw}
    `;
    const result = await this.client.eval(script, {
      keys: [key, attemptKey],
      arguments: [code, String(maxAttempts)],
    });
    const values = result as unknown as string[];
    if (!values || values[0] === 'EXPIRED') return { status: 'EXPIRED' };
    if (values[0] === 'BLOCKED') return { status: 'BLOCKED' };
    if (values[0] === 'INVALID_CODE') return { status: 'INVALID_CODE' };
    if (values[0] === 'SUCCESS' && values[1]) {
      return { status: 'SUCCESS', challenge: JSON.parse(values[1]) as LoginChallenge };
    }
    return { status: 'EXPIRED' };
  }
}
