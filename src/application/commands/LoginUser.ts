import { InvalidCredentialsError } from '../../domain/errors.js';
import type { ChallengeIdGenerator } from '../ports/ChallengeIdGenerator.js';
import type { ChallengeStore } from '../ports/ChallengeStore.js';
import type { Clock } from '../ports/Clock.js';
import type { CodeGenerator } from '../ports/CodeGenerator.js';
import type { EmailSender } from '../ports/EmailSender.js';
import type { LoginAttemptQueries } from '../ports/LoginAttemptQueries.js';
import type { PasswordHasher } from '../ports/PasswordHasher.js';
import type { UserRepository } from '../ports/UserRepository.js';

export interface LoginInput {
  email: string;
  password: string;
}

export class LoginUser {
  constructor(
    private readonly users: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly codeGenerator: CodeGenerator,
    private readonly challengeIds: ChallengeIdGenerator,
    private readonly challenges: ChallengeStore,
    private readonly emailSender: EmailSender,
    private readonly attempts: LoginAttemptQueries,
    private readonly clock: Clock,
  ) {}

  async execute(input: LoginInput): Promise<{ challengeId: string; expiresIn: number }> {
    const email = input.email.toLowerCase();
    const user = await this.users.findByEmail(email);
    if (!user || !user.verified || !(await this.passwordHasher.verify(input.password, user.passwordHash))) {
      await this.attempts.add({ email, status: 'INVALID_CREDENTIALS', occurredAt: new Date(this.clock.now()).toISOString() });
      throw new InvalidCredentialsError();
    }

    const ttl = 60;
    const challengeId = this.challengeIds.generate();
    const code = this.codeGenerator.generate();
    await this.challenges.save(challengeId, { email, code, expiresAt: this.clock.now() + ttl * 1000 }, ttl);
    await this.emailSender.sendLoginCode(user, code);
    await this.attempts.add({ email, status: 'CODE_SENT', occurredAt: new Date(this.clock.now()).toISOString() });
    return { challengeId, expiresIn: ttl };
  }
}
