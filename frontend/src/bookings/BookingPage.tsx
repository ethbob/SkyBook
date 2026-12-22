import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCurrentUser } from '../auth/useCurrentUser';
import { bookingStatusLabels, createPayment, getBooking, priceFormatter } from './api';

export default function BookingPage() {
  const user = useCurrentUser();
  const { id } = useParams();
  const bookingId = Number(id);
  if (user.isPending) return <p>Проверяем сессию…</p>;
  if (user.isError) return <p className="form-error">Не удалось проверить сессию.</p>;
  if (!user.data) return <Navigate to="/login" replace />;
  if (!Number.isInteger(bookingId) || bookingId < 1 || bookingId > 2147483647) return <p>Бронирование не найдено.</p>;
  return <BookingDetails key={`${user.data.id}-${bookingId}`} userId={user.data.id} id={bookingId} />;
}

function BookingDetails({ id, userId }: { id: number; userId: number }) {
  const query = useQuery({ queryKey: ['bookings', userId, id], queryFn: ({ signal }) => getBooking(id, signal), refetchInterval: (query) => query.state.data?.status === 'PENDING' ? 5000 : false });
  const [params] = useSearchParams();
  const payment = useMutation({ mutationFn: () => createPayment(id), onSuccess: (url) => window.location.assign(url) });
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  if (query.isError) return <p className="form-error" role="alert">{query.error instanceof ApiError ? query.error.message : 'Не удалось загрузить бронирование'}. <Link to="/account">К личному кабинету</Link></p>;
  if (!query.data) return <p>Загружаем бронирование…</p>;
  const item = query.data;
  const remaining = item.expiresAt ? Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - now) / 1000)) : 0;
  const timer = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
  return <section className="checkout-page">
    <Link to="/account">← Личный кабинет</Link>
    <h1>Бронирование {item.bookingCode}</h1>
    <div className="booking-summary">
      <h2>{bookingStatusLabels[item.status]}</h2>
      {params.get('payment') === 'success' && item.status === 'PENDING' && <p role="status">Ожидаем подтверждение платежа от Stripe…</p>}
      {params.get('payment') === 'cancelled' && item.status === 'PENDING' && <p>Вы вернулись со страницы оплаты. Резерв действует до окончания таймера.</p>}
      {item.status === 'PENDING' && <p>До окончания резервирования: <strong>{timer}</strong></p>}
      <p>{item.flight.flightNumber} · {item.flight.departureAirport.city} → {item.flight.arrivalAirport.city} · {item.tariff.name}</p>
      {item.passengers.map((passenger) => <div className="booking-passenger" key={passenger.id}>
        <strong>{passenger.firstName} {passenger.lastName}</strong> · Место {passenger.seat?.seatNumber ?? 'освобождено'}
        {passenger.ticket && <p>Номер электронного билета: {passenger.ticket.ticketNumber}</p>}
        {passenger.bookingServices.map((service, index) => <p key={index}>{service.service.name} × {service.quantity}</p>)}
      </div>)}
      <p>Итоговая стоимость: <strong>{priceFormatter.format(Number(item.totalPrice))}</strong></p>
      {item.status === 'PENDING' && remaining > 0 && <>
        <p className="flight-hint">Тестовая оплата через Stripe.</p>
        {payment.isError && <p className="form-error" role="alert">{payment.error instanceof ApiError ? payment.error.message : 'Не удалось открыть страницу оплаты'}</p>}
        <button disabled={payment.isPending} onClick={() => payment.mutate()}>{payment.isPending ? 'Открываем Stripe…' : 'Оплатить'}</button>
      </>}
    </div>
  </section>;
}
