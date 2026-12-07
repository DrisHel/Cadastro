import { Router } from 'express';
import type { LoginUser } from '../../application/commands/LoginUser.js';
import type { VerifyLogin } from '../../application/commands/VerifyLogin.js';
import type { GetMe } from '../../application/queries/GetMe.js';
import type { ListLoginAttempts } from '../../application/queries/ListLoginAttempts.js';
import { listLoginAttemptsQuerySchema, loginSchema, verifyLoginSchema } from './schemas.js';

export function createAuthRoutes(useCases: {
  login: LoginUser;
  verifyLogin: VerifyLogin;
  listAttempts: ListLoginAttempts;
}): Router {
  const router = Router();

  router.post('/login', async (req, res) => {
    const input = loginSchema.parse(req.body);
    res.json(await useCases.login.execute(input));
  });

  router.post('/2fa/verify', async (req, res) => {
    const input = verifyLoginSchema.parse(req.body);
    res.json(await useCases.verifyLogin.execute(input));
  });

  router.get('/attempts', async (req, res) => {
    const input = listLoginAttemptsQuerySchema.parse(req.query);
    res.json(await useCases.listAttempts.execute(input));
  });

  return router;
}

export function createMeRoute(getMe: GetMe): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    const header = req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Não autorizado' });
      return;
    }
    res.json(await getMe.execute(token));
  });

  return router;
}
