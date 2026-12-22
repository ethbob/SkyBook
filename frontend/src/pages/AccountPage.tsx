import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingStatusLabels, getBookings, priceFormatter } from '../bookings/api';
import { useCurrentUser } from '../auth/useCurrentUser';

const dateFormatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export default function AccountPage() {
  const currentUser = useCurrentUser();
  const location = useLocation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const bookings = useQuery({
    queryKey: ['bookings', currentUser.data?.id], queryFn: ({ signal }) => getBookings(signal), enabled: Boolean(currentUser.data),
    refetchInterval: (query) => query.state.data?.some((item) => item.status === 'PENDING' || item.payments?.some((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt)) ? 5000 : false,
  });
  if (currentUser.isPending) return <p>Проверяем сессию…</p>;
  if (currentUser.isError) return <section><p role="alert">Не удалось получить данные аккаунта.</p><button onClick={() => currentUser.refetch()}>Повторить попытку</button></section>;
  if (!currentUser.data) return <Navigate to="/login" replace />;

  const user = currentUser.data;
  const created = bookings.data?.find((item) => item.id === location.state?.createdBookingId && item.status === 'PENDING');
  return (
    <section className="account-home">
      <h1>Личный кабинет</h1>
      <div className="account-profile"><strong>{user.firstName} {user.lastName}</strong><span>{user.email}</span><span>{user.role === 'ADMIN' ? 'Администратор' : 'Пассажир'}</span></div>
      <p><Link className="primary-link" to="/account/passengers">Мои пассажиры</Link></p>
      <h2>Мои бронирования</h2>
      {created && created.expiresAt && new Date(created.expiresAt).getTime() > now && <div className="reservation-success" role="status">
        <strong>Места успешно зарезервированы!</strong>
        <p>Бронь {created.bookingCode} доступна для оплаты в течение 15 минут. Откройте её в списке ниже.</p>
      </div>}
      {bookings.isPending ? <p>Загружаем бронирования…</p> : bookings.isError ? <p role="alert">Не удалось загрузить бронирования. <button onClick={() => bookings.refetch()}>Повторить</button></p> : bookings.data.length === 0 ? <p>У вас пока нет бронирований.</p> : <div className="account-bookings">
        {bookings.data.map((item) => {
          const remaining = item.expiresAt ? Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - now) / 1000)) : 0;
          const timer = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
          const refundPending = item.payments?.some((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt);
          return <Link className={`account-booking${created?.id === item.id ? ' account-booking-new' : ''}`} key={item.id} to={`/account/bookings/${item.id}`}>
            <div className="account-booking-heading"><strong>{item.flight.departureAirport.city} → {item.flight.arrivalAirport.city}</strong><strong>{priceFormatter.format(Number(item.totalPrice))}</strong></div>
            <span>Рейс {item.flight.flightNumber} · {dateFormatter.format(new Date(item.flight.departureTime))} · {item.bookingCode}</span>
            <span>{refundPending ? 'Возврат обрабатывается' : bookingStatusLabels[item.status]}{item.status === 'PENDING' && ` · До конца резерва ${timer}`}</span>
            <span className="account-booking-action">Открыть бронирование →</span>
          </Link>;
        })}
      </div>}
    </section>
  );
}
