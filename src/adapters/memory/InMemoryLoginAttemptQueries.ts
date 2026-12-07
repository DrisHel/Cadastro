import type { ListLoginAttemptsFilter, LoginAttempt, LoginAttemptQueries, Page } from '../../application/ports/LoginAttemptQueries.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemoryLoginAttemptQueries implements LoginAttemptQueries {
  constructor(private readonly db: InMemoryDatabase) {}

  async add(attempt: LoginAttempt): Promise<void> {
    this.db.loginAttempts.push(attempt);
  }

  async list(filter: ListLoginAttemptsFilter): Promise<Page<LoginAttempt>> {
    const matching = this.db.loginAttempts
      .filter((attempt) => (!filter.email || attempt.email === filter.email) &&
        (!filter.status || attempt.status === filter.status))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    const start = (filter.page - 1) * filter.pageSize;
    return {
      items: matching.slice(start, start + filter.pageSize).map((item) => ({ ...item, status: item.status as LoginAttempt['status'] })),
      total: matching.length,
      page: filter.page,
      pageSize: filter.pageSize,
    };
  }
}
