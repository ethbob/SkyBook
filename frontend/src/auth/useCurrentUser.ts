import { useQuery } from '@tanstack/react-query';
import { getCurrentUser } from './api';

export const currentUserKey = ['auth', 'me'] as const;

export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: getCurrentUser,
    retry: false,
    staleTime: 30_000,
  });
}
