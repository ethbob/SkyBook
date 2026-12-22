import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCurrentUser } from '../auth/useCurrentUser';
import { bookingStatusLabels, calculateRefund, cancelBooking, createPayment, downloadTickets, getBooking, priceFormatter } from './api';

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

export function GuestBookingPage() {
  const { id } = useParams();
  const location = useLocation();
  const bookingId = Number(id);
  const fragmentToken = new URLSearchParams(location.hash.slice(1)).get('token');
  const storageKey = `skybook-guest-booking-${bookingId}`;
  const validToken = (token: string | null) => /^[a-f0-9]{64}$/.test(token ?? '');
  let storedToken: string | null = null;
  try { storedToken = sessionStorage.getItem(storageKey); } catch { /* Link remains usable without storage. */ }
  const token = validToken(fragmentToken) ? fragmentToken : validToken(storedToken) ? storedToken : null;
  useEffect(() => {
    if (validToken(fragmentToken)) {
      try { sessionStorage.setItem(storageKey, fragmentToken!); } catch { /* Link remains usable without storage. */ }
    }
  }, [fragmentToken, storageKey]);
  if (!Number.isInteger(bookingId) || bookingId < 1 || bookingId > 2147483647 || !token) {
    return <p className="form-error" role="alert">Откройте защищённую ссылку на бронирование из письма или сохранённую при оформлении. <Link to="/">Вернуться к поиску</Link></p>;
  }
  return <BookingDetails key={`${bookingId}-${token}`} id={bookingId} guestToken={token} emailSent={typeof location.state?.emailSent === 'boolean' ? location.state.emailSent : undefined} />;
}

function BookingDetails({ id, userId, guestToken, emailSent }: { id: number; userId?: number; guestToken?: string; emailSent?: boolean }) {
  const queryClient = useQueryClient();
  const queryKey = guestToken ? ['guest-booking', id, guestToken] : ['bookings', userId, id];
  const back = guestToken ? '/' : '/account';
  const [copied, setCopied] = useState(false);
  const query = useQuery({
    queryKey, queryFn: ({ signal }) => getBooking(id, signal, guestToken),
    refetchInterval: (query) => {
      const booking = query.state.data;
      return booking?.status === 'PENDING' || (booking?.status === 'CONFIRMED' && booking.ticketEmailStatus === 'PENDING') || booking?.payments?.some((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt) ||
        (booking?.status === 'CANCELLED' && booking.payments?.some((payment) => payment.status === 'PENDING')) ? 3000 : false;
    },
  });
  const [confirmCancel, setConfirmCancel] = useState(false);
  const ticketDownload = useMutation({ mutationFn: (code: string) => downloadTickets(id, code, guestToken) });
  const cancellation = useMutation({
    mutationFn: () => cancelBooking(id, guestToken),
    onSuccess: async (item) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, item);
      setConfirmCancel(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: guestToken ? queryKey : ['bookings', userId] }),
        queryClient.invalidateQueries({ queryKey: ['flight-seats', item.flight.id] }),
        queryClient.invalidateQueries({ queryKey: ['flight', item.flight.id] }),
        queryClient.invalidateQueries({ queryKey: ['flight-search'] }),
      ]);
    },
  });
  const [params] = useSearchParams();
  const payment = useMutation({ mutationFn: () => createPayment(id, guestToken), onSuccess: (url) => window.location.assign(url) });
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  if (query.isError) return <p className="form-error" role="alert">{query.error instanceof ApiError ? query.error.message : 'Не удалось загрузить бронирование'}. <Link to={back}>{guestToken ? 'К поиску рейсов' : 'К личному кабинету'}</Link></p>;
  if (!query.data) return <p>Загружаем бронирование…</p>;
  const item = query.data;
  const remaining = item.expiresAt ? Math.max(0, Math.ceil((new Date(item.expiresAt).getTime() - now) / 1000)) : 0;
  const payments = item.payments ?? [];
  const refundPending = payments.some((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt);
  const refundFailed = payments.some((payment) => payment.status === 'SUCCEEDED' && !payment.refundRequestedAt && payment.stripeRefundId);
  const refunded = payments.find((payment) => payment.status === 'REFUNDED');
  const refundedAmount = refunded?.refundAmount ?? refunded?.amount;
  const pendingRefund = payments.find((payment) => payment.status === 'SUCCEEDED' && payment.refundRequestedAt);
  const refundQuote = calculateRefund(item.totalPrice);
  const canCancel = (item.status === 'PENDING' || item.status === 'CONFIRMED') && !refundPending;
  const timer = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
  return <section className="checkout-page">
    <Link to={back}>← {guestToken ? 'К поиску рейсов' : 'Личный кабинет'}</Link>
    <h1>Бронирование {item.bookingCode}</h1>
    {guestToken && <section className="reservation-success guest-access">
      <h3>Доступ к гостевому бронированию</h3>
      {item.guestEmail && <p>Контактная почта: {item.guestEmail}</p>}
      {emailSent === true && <p>Письмо с защищённой ссылкой отправлено.</p>}
      {emailSent === false && <p>Письмо пока не отправлено. Сохраните ссылку для доступа к заказу.</p>}
      <p>По этой защищённой ссылке можно вернуться к оплате, просмотру билетов или отмене заказа.</p>
      <div className="guest-link"><input readOnly aria-label="Защищённая ссылка" value={`${window.location.origin}/guest-bookings/${id}#token=${guestToken}`} onFocus={(event) => event.target.select()} />
        <button type="button" className="secondary-button" onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/guest-bookings/${id}#token=${guestToken}`); setCopied(true); } catch { setCopied(false); } }}>{copied ? 'Скопировано' : 'Копировать ссылку'}</button></div>
    </section>}
    <div className="booking-summary">
      <h2>{bookingStatusLabels[item.status]}</h2>
      {refundPending && <p role="status">Возврат {priceFormatter.format(Number(pendingRefund?.refundAmount ?? refundQuote))} обрабатывается. Места будут освобождены после подтверждения Stripe.</p>}
      {refundFailed && <p className="form-error" role="alert">Stripe не подтвердил возврат. Бронирование сохранено, можно повторить отмену.</p>}
      {refunded && refundedAmount && <section className="refund-receipt" aria-label="Сведения о возврате">
        <h3>Возврат подтверждён Stripe</h3>
        <dl><dt>Оплачено</dt><dd>{priceFormatter.format(Number(refunded.amount))}</dd><dt>Возвращено</dt><dd>{priceFormatter.format(Number(refundedAmount))}</dd><dt>Удержано</dt><dd>{priceFormatter.format(Number(refunded.amount) - Number(refundedAmount))}</dd>
          {refunded.refundedAt && <><dt>Дата возврата</dt><dd>{new Date(refunded.refundedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Minsk' })}</dd></>}
          {refunded.stripeRefundId && <><dt>Номер возврата Stripe</dt><dd>{refunded.stripeRefundId}</dd></>}
        </dl><p className="flight-hint">Тестовый возврат на исходную карту.</p>
      </section>}
      {params.get('payment') === 'success' && item.status === 'PENDING' && <p role="status">Ожидаем подтверждение платежа от Stripe…</p>}
      {params.get('payment') === 'cancelled' && item.status === 'PENDING' && <p>Вы вернулись со страницы оплаты. Резерв действует до окончания таймера.</p>}
      {item.status === 'PENDING' && <p>До окончания резервирования: <strong>{timer}</strong></p>}
      <p>{item.flight.flightNumber} · {item.flight.departureAirport.city} → {item.flight.arrivalAirport.city} · {item.tariff.name}</p>
      {item.passengers.map((passenger) => <div className="booking-passenger" key={passenger.id}>
        <strong>{passenger.firstName} {passenger.lastName}</strong> · Место {passenger.seat?.seatNumber ?? 'освобождено'}
        {passenger.ticket && <p>Номер электронного билета: {passenger.ticket.ticketNumber}{item.status === 'CANCELLED' && ' (недействителен)'}</p>}
        {passenger.bookingServices.map((service, index) => <p key={index}>{service.service.name} × {service.quantity}</p>)}
      </div>)}
      <p>Итоговая стоимость: <strong>{priceFormatter.format(Number(item.totalPrice))}</strong></p>
      {item.status === 'PENDING' && remaining > 0 && <>
        <p className="flight-hint">Тестовая оплата через Stripe.</p>
        {payment.isError && <p className="form-error" role="alert">{payment.error instanceof ApiError ? payment.error.message : 'Не удалось открыть страницу оплаты'}</p>}
        <button disabled={payment.isPending || cancellation.isPending || confirmCancel} onClick={() => payment.mutate()}>{payment.isPending ? 'Открываем Stripe…' : 'Оплатить через Stripe'}</button>
      </>}
      {item.status === 'CONFIRMED' && <div className="ticket-download">
        <button type="button" className="secondary-button" disabled={ticketDownload.isPending} onClick={() => ticketDownload.mutate(item.bookingCode)}>{ticketDownload.isPending ? 'Готовим билеты…' : 'Скачать билеты PDF'}</button>
        {item.ticketEmailStatus === 'SENT' && <p role="status">Письмо с билетами передано почтовому сервису.</p>}
        {item.ticketEmailStatus === 'PENDING' && <p role="status">Письмо с билетами ожидает отправки.</p>}
        {item.ticketEmailStatus === 'FAILED' && <p role="alert">Не удалось отправить письмо. Билеты доступны для скачивания.</p>}
        {ticketDownload.isError && <p className="form-error" role="alert">{ticketDownload.error instanceof ApiError ? ticketDownload.error.message : 'Не удалось скачать билеты'}</p>}
      </div>}
      {canCancel && <div className="booking-cancel">
        {cancellation.isError && <p className="form-error" role="alert">{cancellation.error instanceof ApiError ? cancellation.error.message : 'Не удалось отменить бронирование'}</p>}
        {confirmCancel ? <div role="group" aria-label="Подтверждение отмены">
          <p>Отменить бронирование? {item.status === 'CONFIRMED' ? `Stripe вернёт 75% оплаченной суммы (${priceFormatter.format(refundQuote)}). Удерживается ${priceFormatter.format(Number(item.totalPrice) - refundQuote)}. После подтверждения возврата места будут освобождены.` : 'Зарезервированные места будут освобождены.'}</p>
          <button type="button" className="danger-button" disabled={cancellation.isPending} onClick={() => cancellation.mutate()}>{cancellation.isPending ? 'Отменяем…' : 'Подтвердить отмену'}</button>
          <button type="button" className="secondary-button" disabled={cancellation.isPending} onClick={() => setConfirmCancel(false)}>Оставить бронирование</button>
        </div> : <button type="button" className="delete-button" disabled={payment.isPending} onClick={() => setConfirmCancel(true)}>Отменить бронирование</button>}
      </div>}
    </div>
  </section>;
}
