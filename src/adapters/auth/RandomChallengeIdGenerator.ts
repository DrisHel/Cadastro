import { randomUUID } from 'node:crypto';
import type { ChallengeIdGenerator } from '../../application/ports/ChallengeIdGenerator.js';

export class RandomChallengeIdGenerator implements ChallengeIdGenerator {
  generate(): string {
    return randomUUID();
  }
}
