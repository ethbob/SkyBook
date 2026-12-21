import { Router } from 'express';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import { prisma } from '../db.js';
import { requireAuth } from './middleware.js';
import { clearSession, setSession } from './session.js';
import { publicUserSelect } from './user.js';
import { loginSchema, registerSchema } from './validation.js';

const router = Router();
const saltRounds = 12;

router.use((_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});

router.post('/register', async (request, response) => {
  const result = registerSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({
      message: 'Проверьте данные регистрации',
      fieldErrors: result.error.flatten().fieldErrors,
    });
    return;
  }

  const { password, ...registration } = result.data;
  const passwordHash = await bcrypt.hash(password, saltRounds);

  try {
    const user = await prisma.user.create({
      data: { ...registration, passwordHash, role: 'PASSENGER' },
      select: publicUserSelect,
    });

    setSession(response, user.id);
    response.status(201).json({ user });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      response.status(409).json({ message: 'Аккаунт с таким адресом уже существует' });
      return;
    }
    throw error;
  }
});

router.post('/login', async (request, response) => {
  const result = loginSchema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({
      message: 'Проверьте данные для входа',
      fieldErrors: result.error.flatten().fieldErrors,
    });
    return;
  }

  const account = await prisma.user.findUnique({
    where: { email: result.data.email },
    select: { ...publicUserSelect, passwordHash: true },
  });

  if (!account || !(await bcrypt.compare(result.data.password, account.passwordHash))) {
    response.status(401).json({ message: 'Неверная электронная почта или пароль' });
    return;
  }

  const { passwordHash: _passwordHash, ...user } = account;
  setSession(response, user.id);
  response.json({ user });
});

router.post('/logout', (_request, response) => {
  clearSession(response);
  response.sendStatus(204);
});

router.get('/me', requireAuth, (_request, response) => {
  response.json({ user: response.locals.user });
});

export default router;
