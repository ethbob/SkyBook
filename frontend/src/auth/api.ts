import { ApiError, requestApi } from '../api/client';

export type UserRole = 'PASSENGER' | 'ADMIN';

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  createdAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  firstName: string;
  lastName: string;
}

interface UserResponse {
  user: User;
}

async function postUser(path: string, input: LoginInput | RegisterInput): Promise<User> {
  const response = await requestApi(`/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data: UserResponse = await response.json();
  return data.user;
}

export function login(input: LoginInput) {
  return postUser('/login', input);
}

export function register(input: RegisterInput) {
  return postUser('/register', input);
}

export async function getCurrentUser(): Promise<User | null> {
  try {
    const response = await requestApi('/auth/me');
    const data: UserResponse = await response.json();
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logout() {
  await requestApi('/auth/logout', { method: 'POST' });
}
