import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate } from 'react-router-dom';
import { useCurrentUser } from '../auth/useCurrentUser';
import { getNotifications, readNotification } from './api';

export function useNotifications(userId?: number) {
  return useQuery({
    queryKey: ['notifications', userId], queryFn: ({ signal }) => getNotifications(signal), enabled: userId !== undefined,
  });
}

export default function NotificationsPage() {
  const user = useCurrentUser();
  const queryClient = useQueryClient();
  const notifications = useNotifications(user.data?.id);
  const markRead = useMutation({
    mutationFn: readNotification,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications', user.data?.id] }),
  });
  if (user.isPending) return <p>Проверяем сессию…</p>;
  if (user.isError) return <p role="alert">Не удалось проверить сессию.</p>;
  if (!user.data) return <Navigate to="/login" replace />;
  return <section>
    <Link to="/account">← Личный кабинет</Link>
    <h1>Уведомления</h1>
    {notifications.isPending ? <p>Загружаем уведомления…</p> : notifications.isError ? <p role="alert">Не удалось загрузить уведомления. <button onClick={() => notifications.refetch()}>Повторить</button></p> : notifications.data.items.length === 0 ? <p>У вас пока нет уведомлений.</p> : <div className="notification-list">
      {notifications.data.items.map((item) => <article key={item.id} className={`notification-item${item.isRead ? '' : ' notification-unread'}`}>
        <p>{item.message}</p>
        <small>{new Date(item.createdAt).toLocaleString('ru-RU', { timeZone: 'Europe/Minsk' })} · {item.isRead ? 'Прочитано' : 'Новое'}</small>
        {!item.isRead && <button className="secondary-button" disabled={markRead.isPending} onClick={() => markRead.mutate(item.id)}>Отметить прочитанным</button>}
      </article>)}
    </div>}
    {markRead.isError && <p className="form-error" role="alert">Не удалось отметить уведомление прочитанным.</p>}
  </section>;
}
