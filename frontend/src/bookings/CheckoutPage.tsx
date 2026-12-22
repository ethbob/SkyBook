import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCurrentUser } from '../auth/useCurrentUser';
import { getFlight, getFlightSeats, getTariffs } from '../flights/api';
import { emptyIdentity, getSavedPassengers, passengerIdentity } from '../passengers/api';
import PassengerIdentityFields from '../passengers/PassengerIdentityFields';
import { createBooking, createGuestBooking, getCountries, getServices, priceFormatter, type PassengerInput } from './api';

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });
const validId = (id: number) => Number.isInteger(id) && id > 0 && id <= 2147483647;

export default function CheckoutPage() {
  const user = useCurrentUser();
  const location = useLocation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const flightId = Number(id);
  const tariffId = Number(params.get('tariff'));
  const seatIds = (params.get('seats') ?? '').split(',').map(Number);
  if (user.isPending) return <p>Проверяем сессию…</p>;
  if (user.isError) return <p className="form-error" role="alert">Не удалось проверить сессию. <button onClick={() => user.refetch()}>Повторить</button></p>;
  if (!validId(flightId) || !validId(tariffId) || seatIds.length > 9 || !seatIds.every(validId) || new Set(seatIds).size !== seatIds.length) {
    return <p className="form-error" role="alert">Проверьте выбранный рейс, тариф и места. <Link to="/">Вернуться к поиску</Link></p>;
  }
  return <CheckoutForm key={`${user.data?.id ?? 'guest'}-${flightId}-${tariffId}-${seatIds.join(',')}`} flightId={flightId} tariffId={tariffId} seatIds={seatIds} userId={user.data?.id} returnTo={location.pathname + location.search} />;
}

function CheckoutForm({ flightId, tariffId, seatIds, userId, returnTo }: { flightId: number; tariffId: number; seatIds: number[]; userId?: number; returnTo: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const flight = useQuery({ queryKey: ['flight', flightId], queryFn: ({ signal }) => getFlight(flightId, signal) });
  const seats = useQuery({ queryKey: ['flight-seats', flightId], queryFn: ({ signal }) => getFlightSeats(flightId, signal) });
  const tariffs = useQuery({ queryKey: ['tariffs'], queryFn: getTariffs });
  const services = useQuery({ queryKey: ['services'], queryFn: getServices });
  const countries = useQuery({ queryKey: ['countries'], queryFn: getCountries, staleTime: Infinity });
  const saved = useQuery({ queryKey: ['saved-passengers', userId], queryFn: ({ signal }) => getSavedPassengers(signal), enabled: userId !== undefined });
  const [email, setEmail] = useState('');
  const [selectedProfiles, setSelectedProfiles] = useState<Record<number, number>>({});
  const [passengers, setPassengers] = useState<PassengerInput[]>(() => seatIds.map((seatId) => ({
    ...emptyIdentity, seatId, services: [],
  })));
  const back = `/flights/${flightId}?passengers=${seatIds.length}`;
  const booking = useMutation({
    mutationFn: async () => {
      const input = { flightId, tariffId, passengers };
      return userId === undefined ? createGuestBooking(email, input) : { item: await createBooking(input), token: undefined, emailSent: undefined };
    },
    onSuccess: async ({ item, token, emailSent }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['flight-seats', flightId] }),
        queryClient.invalidateQueries({ queryKey: ['flight', flightId] }),
        queryClient.invalidateQueries({ queryKey: ['flight-search'] }),
        queryClient.invalidateQueries({ queryKey: ['bookings', userId] }),
      ]);
      if (token) navigate(`/guest-bookings/${item.id}#token=${token}`, { replace: true, state: { emailSent } });
      else navigate('/account', { replace: true, state: { createdBookingId: item.id } });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        void seats.refetch();
        void flight.refetch();
      }
    },
  });
  const error = flight.error ?? seats.error ?? tariffs.error ?? services.error ?? countries.error;
  if (error) return <section><Link to={back}>К выбору мест</Link><p className="form-error" role="alert">{error instanceof ApiError ? error.message : 'Не удалось загрузить данные заказа'}</p><button onClick={() => { flight.refetch(); seats.refetch(); tariffs.refetch(); services.refetch(); countries.refetch(); }}>Повторить</button></section>;
  if (!flight.data || !seats.data || !tariffs.data || !services.data || !countries.data) return <p>Загружаем данные заказа…</p>;
  const tariff = tariffs.data.find((item) => item.id === tariffId);
  const map = seats.data.items;
  const catalog = services.data;
  const unavailable = seatIds.some((id) => !map.some((seat) => seat.id === id && seat.status === 'AVAILABLE'));
  const details = flight.data;
  const bookable = ['SCHEDULED', 'DELAYED'].includes(details.status) && new Date(details.departureTime).getTime() > Date.now();
  const validServices = passengers.every((passenger) => passenger.services.every((selected) => catalog.some((service) => service.id === selected.serviceId)));
  const ticketPrice = Math.round(Number(details.basePrice) * 100) + Math.round(Number(tariff?.additionalPrice ?? 0) * 100);
  const total = passengers.reduce((sum, passenger) => sum + ticketPrice + passenger.services.reduce((cost, selected) => {
    const service = catalog.find((item) => item.id === selected.serviceId);
    return cost + Math.round(Number(service?.price ?? 0) * 100) * selected.quantity;
  }, 0), 0) / 100;
  const blocked = unavailable || !bookable || !tariff || !validServices;
  const fields = booking.error instanceof ApiError ? booking.error.fieldErrors : {};

  function updatePassenger(index: number, update: Partial<PassengerInput>) {
    setPassengers((previous) => previous.map((passenger, i) => i === index ? { ...passenger, ...update } : passenger));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blocked && !booking.isPending) booking.mutate();
  }

  return <section className="checkout-page">
    <Link to={back}>← К выбору мест</Link>
    <h1>Оформление бронирования</h1>
    <p>{details.flightNumber} · {details.departureAirport.city} → {details.arrivalAirport.city} · {tariff?.name ?? 'Тариф недоступен'}</p>
    {blocked && <p className="form-error" role="alert">Рейс, тариф, услуги или выбранные места больше недоступны. <Link to={back}>Изменить выбор</Link></p>}
    <form onSubmit={submit}>
      {userId === undefined && <section className="catalog-form guest-contact">
        <h2>Бронирование без регистрации</h2>
        <p>Укажите электронную почту для письма с подтверждением брони и защищённой ссылкой.</p>
        <div className="catalog-fields"><label>Электронная почта<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} disabled={booking.isPending} autoComplete="email" /></label></div>
        <p className="flight-hint">Уже есть аккаунт? <Link to="/login" state={{ returnTo }}>Войдите</Link>, чтобы использовать сохранённых пассажиров.</p>
      </section>}
      {userId !== undefined && saved.isError && <p className="form-error" role="alert">Не удалось загрузить сохранённых пассажиров. Данные можно заполнить вручную.</p>}
      {passengers.map((passenger, index) => <fieldset className="catalog-form checkout-passenger" key={passenger.seatId} disabled={booking.isPending || blocked}>
        <legend>Пассажир {index + 1} · Место {map.find((seat) => seat.id === passenger.seatId)?.seatNumber ?? 'недоступно'}</legend>
        {saved.data && saved.data.length > 0 && <div className="catalog-fields saved-passenger-select"><label>Сохранённый пассажир
          <select value={selectedProfiles[passenger.seatId] || ''} onChange={(event) => {
            const selectedId = Number(event.target.value);
            const profile = saved.data.find((item) => item.id === selectedId);
            setSelectedProfiles((previous) => ({ ...previous, [passenger.seatId]: selectedId }));
            updatePassenger(index, profile ? passengerIdentity(profile) : emptyIdentity);
          }}>
            <option value="">Ввести данные вручную</option>
            {saved.data.map((profile) => <option key={profile.id} value={profile.id} disabled={Object.entries(selectedProfiles).some(([seatId, profileId]) => Number(seatId) !== passenger.seatId && profileId === profile.id)}>{profile.firstName} {profile.lastName}{profile.label ? ` — ${profile.label}` : ''}</option>)}
          </select></label></div>}
        <PassengerIdentityFields value={passenger} countries={countries.data ?? []} minimumExpiry={dateFormat.format(new Date(details.departureTime))} onChange={(update) => updatePassenger(index, update)} />
        <h3>Дополнительные услуги</h3>
        {catalog.length === 0 ? <p>Дополнительные услуги пока недоступны.</p> : <div className="checkout-services">
          {catalog.map((service) => <label key={service.id}>
            <span><strong>{service.name}</strong><small>{service.description} · {priceFormatter.format(Number(service.price))}</small></span>
            <select aria-label={`Количество услуг ${service.name} для пассажира ${index + 1}`} value={passenger.services.find((item) => item.serviceId === service.id)?.quantity ?? 0} onChange={(event) => {
              const quantity = Number(event.target.value);
              const next = passenger.services.filter((item) => item.serviceId !== service.id);
              if (quantity > 0) next.push({ serviceId: service.id, quantity });
              updatePassenger(index, { services: next });
            }}>
              {Array.from({ length: 10 }, (_, quantity) => <option key={quantity} value={quantity}>{quantity}</option>)}
            </select>
          </label>)}
        </div>}
      </fieldset>)}
      <div className="booking-summary">
        <h2>Итоговая стоимость</h2><strong>{priceFormatter.format(total)}</strong>
        <p>Зарезервируйте места на 15 минут. Оплатить или отменить бронь можно {userId === undefined ? 'по защищённой ссылке' : 'в личном кабинете'}.</p>
        {booking.isError && <p className="form-error" role="alert">{booking.error instanceof ApiError ? booking.error.message : 'Не удалось оформить бронирование'}. {fields.passengers?.join('. ')}</p>}
        <button disabled={blocked || booking.isPending}>{booking.isPending ? 'Резервируем места…' : 'Зарезервировать на 15 минут'}</button>
      </div>
    </form>
  </section>;
}
