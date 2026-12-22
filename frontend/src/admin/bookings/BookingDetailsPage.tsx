import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { bookingStatusLabels, priceFormatter } from '../../bookings/api';
import { adminDateFormatter, getAdminBooking, paymentStatusLabels } from './api';

const formatMoney = (value: string) => priceFormatter.format(Number(value));
const formatDate = (value: string) => adminDateFormatter.format(new Date(value));

export default function BookingDetailsPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const bookingId = Number(id);
  const validId = /^\d+$/.test(id ?? '') && Number.isInteger(bookingId) && bookingId > 0 && bookingId <= 2147483647;
  const back = `/admin/bookings${params.size ? `?${params}` : ''}`;
  const booking = useQuery({
    queryKey: ['admin', 'booking', bookingId], queryFn: ({ signal }) => getAdminBooking(bookingId, signal), enabled: validId,
    retry: false, refetchInterval: 10000,
  });
  if (!validId) return <p role="alert">Некорректный идентификатор бронирования. <Link to={back}>К списку</Link></p>;
  if (booking.isPending) return <p>Загружаем бронирование…</p>;
  if (booking.isError) return <section><Link to={back}>← К бронированиям</Link><p className="form-error" role="alert">{booking.error instanceof ApiError ? booking.error.message : 'Не удалось загрузить бронирование'}</p><button onClick={() => booking.refetch()}>Повторить попытку</button></section>;
  const item = booking.data;
  return <section className="catalog-page">
    <Link to={back}>← К бронированиям</Link>
    <div className="catalog-heading"><h1>Бронирование {item.bookingCode}</h1><button className="secondary-button" disabled={booking.isFetching} onClick={() => booking.refetch()}>Обновить</button></div>
    <div className="booking-summary">
      <h2>Сведения о заказе</h2>
      <dl className="admin-booking-facts">
        <dt>Статус</dt><dd>{bookingStatusLabels[item.status]}</dd>
        <dt>Создано</dt><dd>{formatDate(item.createdAt)}</dd>
        {item.status === 'PENDING' && item.expiresAt && <><dt>Резерв до</dt><dd>{formatDate(item.expiresAt)}</dd></>}
        <dt>Заказчик</dt><dd>{item.user ? `${item.user.firstName} ${item.user.lastName}` : 'Гостевое бронирование'}</dd>
        <dt>Электронная почта</dt><dd>{item.user?.email ?? item.guestEmail ?? '—'}</dd>
        <dt>Рейс</dt><dd>{item.flight.flightNumber} · {item.flight.departureAirport.city} ({item.flight.departureAirport.airportCode}) → {item.flight.arrivalAirport.city} ({item.flight.arrivalAirport.airportCode})</dd>
        <dt>Вылет</dt><dd>{formatDate(item.flight.departureTime)}</dd>
        <dt>Прилёт</dt><dd>{formatDate(item.flight.arrivalTime)}</dd>
        <dt>Тариф</dt><dd>{item.tariff.name}</dd>
        <dt>Итоговая стоимость</dt><dd>{formatMoney(item.totalPrice)}</dd>
        {item.ticketEmailStatus && <><dt>Письмо с билетами</dt><dd>{{ PENDING: 'Ожидает отправки', SENT: 'Передано почтовому сервису', FAILED: 'Ошибка отправки' }[item.ticketEmailStatus]}</dd></>}
      </dl>
    </div>
    <div className="booking-summary">
      <h2>Пассажиры ({item.passengers.length})</h2>
      {item.passengers.map((passenger) => <article key={passenger.id} className="booking-passenger">
        <strong>{passenger.firstName} {passenger.lastName}</strong>
        <p>Место: {passenger.seat?.seatNumber ?? 'освобождено'} · Билет: {formatMoney(passenger.ticketPrice)}</p>
        {passenger.ticket && <p>Электронный билет: {passenger.ticket.ticketNumber}{item.status === 'CANCELLED' && ' (недействителен)'}</p>}
        {passenger.bookingServices.length > 0 && <ul>{passenger.bookingServices.map((service, index) => <li key={index}>{service.service.name} × {service.quantity} · {formatMoney(service.price)} за единицу</li>)}</ul>}
      </article>)}
    </div>
    <div className="booking-summary">
      <h2>Оплата и возвраты</h2>
      {item.payments.length === 0 ? <p>Платежей пока нет.</p> : item.payments.map((payment, index) => <article key={index} className="booking-passenger">
        <dl className="admin-booking-facts">
          <dt>Статус</dt><dd>{payment.status === 'SUCCEEDED' && payment.refundRequestedAt ? 'Возврат обрабатывается' : paymentStatusLabels[payment.status]}</dd>
          <dt>Сумма платежа</dt><dd>{formatMoney(payment.amount)}</dd>
          {payment.paidAt && <><dt>Дата оплаты</dt><dd>{formatDate(payment.paidAt)}</dd></>}
          {payment.refundAmount !== null && <><dt>{payment.status === 'REFUNDED' ? 'Возвращённая сумма' : 'Сумма возврата'}</dt><dd>{formatMoney(payment.refundAmount)}</dd></>}
          {payment.refundedAt && <><dt>Дата возврата</dt><dd>{formatDate(payment.refundedAt)}</dd></>}
          {payment.stripeRefundId && <><dt>Идентификатор возврата Stripe</dt><dd>{payment.stripeRefundId}</dd></>}
        </dl>
      </article>)}
    </div>
  </section>;
}
