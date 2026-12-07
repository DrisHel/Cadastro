import 'dotenv/config';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { EmailSender } from './application/ports/EmailSender.js';
import { RegisterUser } from './application/commands/RegisterUser.js';
import { VerifyUser } from './application/commands/VerifyUser.js';
import { ListUsers } from './application/queries/ListUsers.js';
import { InMemoryDatabase } from './adapters/memory/InMemoryDatabase.js';
import { InMemoryUserRepository } from './adapters/memory/InMemoryUserRepository.js';
import { InMemoryUserQueries } from './adapters/memory/InMemoryUserQueries.js';
import { RandomCodeGenerator } from './adapters/code/RandomCodeGenerator.js';
import { ConsoleEmailSender } from './adapters/email/ConsoleEmailSender.js';
import { NodemailerEmailSender } from './adapters/email/NodemailerEmailSender.js';
import { createUserRoutes } from './adapters/http/userRoutes.js';
import { errorHandler } from './adapters/http/errorHandler.js';
import { loadConfig, type AppConfig } from './config.js';
import { BcryptPasswordHasher } from './adapters/auth/BcryptPasswordHasher.js';
import { SystemClock } from './adapters/auth/SystemClock.js';
import { RandomChallengeIdGenerator } from './adapters/auth/RandomChallengeIdGenerator.js';
import { RandomTokenGenerator } from './adapters/auth/RandomTokenGenerator.js';
import { RedisChallengeStore } from './adapters/redis/RedisChallengeStore.js';
import { RedisSessionStore } from './adapters/redis/RedisSessionStore.js';
import { InMemoryLoginAttemptQueries } from './adapters/memory/InMemoryLoginAttemptQueries.js';
import { LoginUser } from './application/commands/LoginUser.js';
import { VerifyLogin } from './application/commands/VerifyLogin.js';
import { GetMe } from './application/queries/GetMe.js';
import { ListLoginAttempts } from './application/queries/ListLoginAttempts.js';
import { createAuthRoutes, createMeRoute } from './adapters/http/authRoutes.js';

/**
 * HEXAGONAL: COMPOSITION ROOT. É o único arquivo que:
 *   1. lê `process.env` (validado pelo Zod em `config.ts`);
 *   2. conhece os adaptadores concretos;
 *   3. conecta adaptadores -> portas -> casos de uso -> HTTP.
 *
 * A escolha da estratégia de e-mail acontece em `createEmailSender()`:
 * trocar `EMAIL_STRATEGY` no `.env` muda o comportamento da aplicação
 * sem alterar uma linha do domínio nem dos casos de uso.
 */

// Mensagens de validação do Zod em português (vale para toda a aplicação).
z.config(z.locales.pt());

const config = loadConfig(process.env);

function createEmailSender(email: AppConfig['email']): EmailSender {
  if (email.strategy === 'nodemailer') {
    return new NodemailerEmailSender(email.smtp);
  }
  return new ConsoleEmailSender();
}

// --- adaptadores secundários ---
// CQRS: escrita e leitura têm portas e adaptadores próprios, mas
// compartilham o mesmo armazenamento.
const db = new InMemoryDatabase();
const userRepository = new InMemoryUserRepository(db);
const userQueries = new InMemoryUserQueries(db);
const emailSender = createEmailSender(config.email);
const codeGenerator = new RandomCodeGenerator();
const passwordHasher = new BcryptPasswordHasher();
const clock = new SystemClock();
const challengeStore = new RedisChallengeStore(config.redisUrl, clock);
const sessionStore = new RedisSessionStore(config.redisUrl);
try {
  await challengeStore.connect();
  await sessionStore.connect();
} catch {
  console.error(`Não foi possível conectar ao Redis em ${config.redisUrl}. Execute "docker compose up -d redis".`);
  process.exit(1);
}
const attempts = new InMemoryLoginAttemptQueries(db);

// --- commands (escrita) e queries (leitura): recebem só interfaces ---
const registerUser = new RegisterUser(userRepository, emailSender, codeGenerator, passwordHasher);
const verifyUser = new VerifyUser(userRepository);
const listUsers = new ListUsers(userQueries);
const login = new LoginUser(userRepository, passwordHasher, codeGenerator, new RandomChallengeIdGenerator(), challengeStore, emailSender, attempts, clock);
const verifyLogin = new VerifyLogin(challengeStore, sessionStore, userRepository, attempts, clock, new RandomTokenGenerator(), config.sessionTtlSeconds);
const getMe = new GetMe(sessionStore);
const listAttempts = new ListLoginAttempts(attempts);

// --- adaptador primário HTTP ---
const app = express();
app.use(express.json());
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));
app.use('/users', createUserRoutes({ registerUser, verifyUser, listUsers }));
app.use('/auth', createAuthRoutes({ login, verifyLogin, listAttempts }));
app.use('/me', createMeRoute(getMe));
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`Cadastro rodando em http://localhost:${config.port} (e-mail: ${emailSender.constructor.name})`);
});
