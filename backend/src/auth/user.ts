import type { Prisma } from '@prisma/client';

export const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type PublicUser = Prisma.UserGetPayload<{ select: typeof publicUserSelect }>;

declare global {
  namespace Express {
    interface Locals {
      user?: PublicUser;
    }
  }
}
