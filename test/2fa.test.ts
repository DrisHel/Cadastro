import { test } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryDatabase } from '../src/adapters/memory/InMemoryDatabase.js';
import { InMemoryUserRepository } from '../src/adapters/memory/InMemoryUserRepository.js';
import { InMemoryChallengeStore } from '../src/adapters/memory/InMemoryChallengeStore.js';
import { InMemorySessionStore } from '../src/adapters/memory/InMemorySessionStore.js';
import { InMemoryLoginAttemptQueries } from '../src/adapters/memory/InMemoryLoginAttemptQueries.js';
import { RegisterUser } from '../src/application/commands/RegisterUser.js';
import { VerifyUser } from '../src/application/commands/VerifyUser.js';
import { LoginUser } from '../src/application/commands/LoginUser.js';
import { VerifyLogin } from '../src/application/commands/VerifyLogin.js';
import { GetMe } from '../src/application/queries/GetMe.js';
import type { EmailSender } from '../src/application/ports/EmailSender.js';

class FakeClock { time = 1000; now = () => this.time; advance(ms: number) { this.time += ms; } }
const fixedCode = { generate: () => '123456' };
const fixedChallenge = { generate: () => 'challenge-1' };
const fixedToken = { generate: () => 'token-1' };
const fakeHasher = {
  hash: async (password: string) => `hash:${password}`,
  verify: async (password: string, hash: string) => hash === `hash:${password}`,
};
class SpyEmail implements EmailSender {
  loginCodes: string[] = [];
  async sendVerificationCode(): Promise<void> {}
  async sendLoginCode(_to: { name: string; email: string }, code: string): Promise<void> {
    this.loginCodes.push(code);
  }
}

async function setup() {
  const db = new InMemoryDatabase();
  const users = new InMemoryUserRepository(db);
  const clock = new FakeClock();
  const challenges = new InMemoryChallengeStore(db, clock);
  const sessions = new InMemorySessionStore(db, clock);
  const attempts = new InMemoryLoginAttemptQueries(db);
  const email = new SpyEmail();
  const register = new RegisterUser(users, email, fixedCode, fakeHasher);
  const verify = new VerifyUser(users);
  await register.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'senha123' });
  await verify.execute({ email: 'ana@ifrs.edu.br', code: '123456' });
  const login = new LoginUser(users, fakeHasher, fixedCode, fixedChallenge, challenges, email, attempts, clock);
  const verifyLogin = new VerifyLogin(challenges, sessions, users, attempts, clock, fixedToken, 1800);
  return { clock, login, verifyLogin, getMe: new GetMe(sessions), email };
}

test('login envia código e o 2FA correto cria sessão', async () => {
  const { login, verifyLogin, getMe, email } = await setup();
  const challenge = await login.execute({ email: 'ana@ifrs.edu.br', password: 'senha123' });
  assert.deepEqual(challenge, { challengeId: 'challenge-1', expiresIn: 60 });
  assert.deepEqual(email.loginCodes, ['123456']);

  const result = await verifyLogin.execute({ challengeId: 'challenge-1', code: '123456' });
  assert.deepEqual(result, { token: 'token-1', expiresIn: 1800 });
  assert.deepEqual(await getMe.execute(result.token), { name: 'Ana', email: 'ana@ifrs.edu.br' });
});

test('credenciais erradas e usuário inexistente usam a mesma resposta', async () => {
  const { login } = await setup();
  await assert.rejects(login.execute({ email: 'ana@ifrs.edu.br', password: 'errada' }), /E-mail ou senha inválidos/);
  await assert.rejects(login.execute({ email: 'ninguem@ifrs.edu.br', password: 'senha123' }), /E-mail ou senha inválidos/);
});

test('desafio expira e não pode ser reutilizado', async () => {
  const { clock, login, verifyLogin } = await setup();
  await login.execute({ email: 'ana@ifrs.edu.br', password: 'senha123' });
  await verifyLogin.execute({ challengeId: 'challenge-1', code: '123456' });
  await assert.rejects(verifyLogin.execute({ challengeId: 'challenge-1', code: '123456' }), /Desafio inválido/);

  await login.execute({ email: 'ana@ifrs.edu.br', password: 'senha123' });
  clock.advance(61_000);
  await assert.rejects(verifyLogin.execute({ challengeId: 'challenge-1', code: '123456' }), /Desafio inválido/);
});

test('a sexta tentativa errada bloqueia o desafio', async () => {
  const { login, verifyLogin } = await setup();
  await login.execute({ email: 'ana@ifrs.edu.br', password: 'senha123' });
  for (let attempt = 0; attempt < 5; attempt++) {
    await assert.rejects(verifyLogin.execute({ challengeId: 'challenge-1', code: '000000' }), /Código inválido/);
  }
  await assert.rejects(verifyLogin.execute({ challengeId: 'challenge-1', code: '000000' }), /Muitas tentativas/);
});
