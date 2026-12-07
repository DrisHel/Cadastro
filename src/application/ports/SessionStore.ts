export interface SessionData {
  name: string;
  email: string;
}

export interface SessionStore {
  create(token: string, session: SessionData, ttlSeconds: number): Promise<void>;
  get(token: string): Promise<SessionData | undefined>;
  delete(token: string): Promise<void>;
}
