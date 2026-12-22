import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useCurrentUser } from '../auth/useCurrentUser';
import { getFlight, getFlightSeats, getTariffs } from '../flights/api';
import { createBooking, getCountries, getServices, priceFormatter, type PassengerInput } from './api';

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
  if (!user.data) return <Navigate to="/login" state={{ returnTo: location.pathname + location.search }} replace />;
  if (!validId(flightId) || !validId(tariffId) || seatIds.length > 9 || !seatIds.every(validId) || new Set(seatIds).size !== seatIds.length) {
    return <p className="form-error" role="alert">Проверьте выбранный рейс, тариф и места. <Link to="/">Вернуться к поиску</Link></p>;
  }
  return <CheckoutForm key={`${user.data.id}-${flightId}-${tariffId}-${seatIds.join(',')}`} flightId={flightId} tariffId={tariffId} seatIds={seatIds} userId={user.data.id} />;
}

function CheckoutForm({ flightId, tariffId, seatIds, userId }: { flightId: number; tariffId: number; seatIds: number[]; userId: number }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const flight = useQuery({ queryKey: ['flight', flightId], queryFn: ({ signal }) => getFlight(flightId, signal) });
  const seats = useQuery({ queryKey: ['flight-seats', flightId], queryFn: ({ signal }) => getFlightSeats(flightId, signal) });
  const tariffs = useQuery({ queryKey: ['tariffs'], queryFn: getTariffs });
  const services = useQuery({ queryKey: ['services'], queryFn: getServices });
  const countries = useQuery({ queryKey: ['countries'], queryFn: getCountries, staleTime: Infinity });
  const [passengers, setPassengers] = useState<PassengerInput[]>(() => seatIds.map((seatId) => ({
    firstName: '', lastName: '', birthDate: '', passportNumber: '', nationality: '', passportExpiryDate: '', seatId, services: [],
  })));
  const back = `/flights/${flightId}?passengers=${seatIds.length}`;
  const booking = useMutation({
    mutationFn: () => createBooking({ flightId, tariffId, passengers }),
    onSuccess: async (item) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['flight-seats', flightId] }),
        queryClient.invalidateQueries({ queryKey: ['flight', flightId] }),
        queryClient.invalidateQueries({ queryKey: ['flight-search'] }),
        queryClient.invalidateQueries({ queryKey: ['bookings', userId] }),
      ]);
      navigate('/account', { replace: true, state: { createdBookingId: item.id } });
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
      {passengers.map((passenger, index) => <fieldset className="catalog-form checkout-passenger" key={passenger.seatId} disabled={booking.isPending || blocked}>
        <legend>Пассажир {index + 1} · Место {map.find((seat) => seat.id === passenger.seatId)?.seatNumber ?? 'недоступно'}</legend>
        <div className="catalog-fields">
          <label>Имя как в паспорте<input required maxLength={80} value={passenger.firstName} onChange={(e) => updatePassenger(index, { firstName: e.target.value })} /></label>
          <label>Фамилия как в паспорте<input required maxLength={80} value={passenger.lastName} onChange={(e) => updatePassenger(index, { lastName: e.target.value })} /></label>
          <label>Дата рождения<input type="date" required max={dateFormat.format(new Date())} value={passenger.birthDate} onChange={(e) => updatePassenger(index, { birthDate: e.target.value })} /></label>
          <label>Гражданство<select required value={passenger.nationality} onChange={(e) => updatePassenger(index, { nationality: e.target.value })}>
            <option value="">Выберите страну</option>
            {countries.data?.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
          </select></label>
          <label>Номер паспорта<input required minLength={3} maxLength={30} pattern="[A-Za-z0-9]{3,30}" value={passenger.passportNumber} onChange={(e) => updatePassenger(index, { passportNumber: e.target.value.toUpperCase() })} /></label>
          <label>Срок действия паспорта<input type="date" required min={dateFormat.format(new Date(details.departureTime))} value={passenger.passportExpiryDate} onChange={(e) => updatePassenger(index, { passportExpiryDate: e.target.value })} /></label>
        </div>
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
        <p>Зарезервируйте места на 15 минут. Оплатить или отменить бронь можно в личном кабинете.</p>
        {booking.isError && <p className="form-error" role="alert">{booking.error instanceof ApiError ? booking.error.message : 'Не удалось оформить бронирование'}. {fields.passengers?.join('. ')}</p>}
        <button disabled={blocked || booking.isPending}>{booking.isPending ? 'Резервируем места…' : 'Зарезервировать на 15 минут'}</button>
      </div>
    </form>
  </section>;
}
