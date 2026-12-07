export type LoginAttemptStatus =
  | 'INVALID_CREDENTIALS'
  | 'CODE_SENT'
  | 'INVALID_CODE'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'SUCCESS';

export interface LoginAttempt {
  email: string;
  status: LoginAttemptStatus;
  occurredAt: string;
}

export interface ListLoginAttemptsFilter {
  email?: string;
  status?: LoginAttemptStatus;
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface LoginAttemptQueries {
  list(filter: ListLoginAttemptsFilter): Promise<Page<LoginAttempt>>;
  add(attempt: LoginAttempt): Promise<void>;
}
