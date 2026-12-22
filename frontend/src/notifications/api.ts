import { requestApi } from '../api/client';

export interface Notification {
  id: number;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export async function getNotifications(signal?: AbortSignal): Promise<{ items: Notification[]; unreadCount: number }> {
  const response = await requestApi('/notifications', { signal });
  return response.json();
}

export async function readNotification(id: number) {
  await requestApi(`/notifications/${id}/read`, { method: 'PATCH' });
}
