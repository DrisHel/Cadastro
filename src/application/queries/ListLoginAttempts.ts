import type { ListLoginAttemptsFilter, LoginAttempt, LoginAttemptQueries, Page } from '../ports/LoginAttemptQueries.js';

export interface ListLoginAttemptsInput {
  email?: string;
  status?: LoginAttempt['status'];
  page: number;
  pageSize: number;
}

export class ListLoginAttempts {
  constructor(private readonly attempts: LoginAttemptQueries) {}
  async execute(input: ListLoginAttemptsInput): Promise<Page<LoginAttempt>> {
    return this.attempts.list(input);
  }
}
