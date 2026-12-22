import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { bookingStatusLabels, getBookings, priceFormatter } from '../bookings/api';
import { useCurrentUser } from '../auth/useCurrentUser';

export default function AccountPage() {
  const currentUser = useCurrentUser();
  const bookings = useQuery({ queryKey: ['bookings', currentUser.data?.id], queryFn: ({ signal }) => getBookings(signal), enabled: Boolean(currentUser.data) });

  if (currentUser.isPending) return <p>Проверяем сессию…</p>;
  if (currentUser.isError) {
    return (
      <section>
        <p role="alert">Не удалось получить данные аккаунта.</p>
        <button onClick={() => currentUser.refetch()}>Повторить попытку</button>
      </section>
    );
  }
  if (!currentUser.data) return <Navigate to="/login" replace />;

  const user = currentUser.data;
  return (
    <section className="account-card">
      <h1>Личный кабинет</h1>
      <dl>
        <dt>Имя и фамилия</dt>
        <dd>{user.firstName} {user.lastName}</dd>
        <dt>Электронная почта</dt>
        <dd>{user.email}</dd>
        <dt>Роль</dt>
        <dd>{user.role === 'ADMIN' ? 'Администратор' : 'Пассажир'}</dd>
      </dl>
      <h2>Мои бронирования</h2>
      {bookings.isPending ? <p>Загружаем бронирования…</p> : bookings.isError ? <p role="alert">Не удалось загрузить бронирования. <button onClick={() => bookings.refetch()}>Повторить</button></p> : bookings.data.length === 0 ? <p>У вас пока нет бронирований.</p> : <div className="account-bookings">
        {bookings.data.map((item) => <Link className="account-booking" key={item.id} to={`/account/bookings/${item.id}`}><strong>{item.bookingCode} · {item.flight.departureAirport.city} → {item.flight.arrivalAirport.city}</strong><span>{bookingStatusLabels[item.status]} · {priceFormatter.format(Number(item.totalPrice))}</span></Link>)}
      </div>}
    </section>
  );
}
