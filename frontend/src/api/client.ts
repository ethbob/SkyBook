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

export async function requestApi(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`/api${path}`, options);
  if (!response.ok) {
    const error: ErrorResponse | null = await response.json().catch(() => null);
    throw new ApiError(error?.message ?? 'Ошибка запроса. Попробуйте ещё раз.', response.status, error?.fieldErrors);
  }
  return response;
}
