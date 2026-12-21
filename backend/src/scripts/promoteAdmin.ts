import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { emailSchema } from '../auth/validation.js';

const email = emailSchema.safeParse(process.argv[2]);

try {
  if (!email.success) {
    console.error('Использование: npm run admin:promote -- <email>');
    process.exitCode = 1;
  } else {
    await prisma.user.update({
      where: { email: email.data },
      data: { role: 'ADMIN' },
      select: { id: true },
    });
    console.log('Роль ADMIN назначена');
  }
} catch (error) {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
    console.error('Сначала зарегистрируйте пользователя с этим адресом');
  } else {
    console.error('Не удалось назначить роль администратора');
  }
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
