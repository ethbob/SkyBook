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

interface ErrorResponse {
  message?: string;
  fieldErrors?: Record<string, string[]>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/auth${path}`, options);
  if (!response.ok) {
    const error: ErrorResponse = await response.json().catch(() => ({}));
    throw new ApiError(error.message ?? 'Ошибка запроса. Попробуйте ещё раз.', response.status, error.fieldErrors);
  }
  return response;
}

async function postUser(path: string, input: LoginInput | RegisterInput): Promise<User> {
  const response = await request(path, {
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
    const response = await request('/me');
    const data: UserResponse = await response.json();
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logout() {
  await request('/logout', { method: 'POST' });
}
