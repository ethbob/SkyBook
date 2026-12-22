import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getFlight, getFlightSeats, getTariffs } from './api';
import SeatSelection from './SeatSelection';

const dateFormatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const priceFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const statusLabels = { SCHEDULED: 'По расписанию', DELAYED: 'Задержан', BOARDING: 'Посадка', DEPARTED: 'Вылетел', CANCELLED: 'Отменён' };

export default function FlightPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const flightId = Number(id);
  const passengers = Number(params.get('passengers') ?? '1');
  const valid = /^\d+$/.test(id ?? '') && Number.isInteger(flightId) && flightId > 0 && flightId <= 2147483647
    && Number.isInteger(passengers) && passengers >= 1 && passengers <= 9;
  const search = typeof location.state?.search === 'string' ? `/flights?${location.state.search}` : '/';
  if (!valid) return <p className="form-error" role="alert">Некорректные данные рейса. <Link to="/">Вернуться к поиску</Link></p>;
  return <FlightDetails key={`${flightId}-${passengers}`} id={flightId} passengers={passengers} back={search} />;
}

function FlightDetails({ id, passengers, back }: { id: number; passengers: number; back: string }) {
  const flight = useQuery({ queryKey: ['flight', id], queryFn: ({ signal }) => getFlight(id, signal) });
  const seats = useQuery({ queryKey: ['flight-seats', id], queryFn: ({ signal }) => getFlightSeats(id, signal) });
  const tariffs = useQuery({ queryKey: ['tariffs'], queryFn: getTariffs });
  const [tariffId, setTariffId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);

  const error = flight.error ?? seats.error ?? tariffs.error;
  if (error) return <section><Link to={back}>К поиску рейсов</Link><p className="form-error" role="alert">{error instanceof ApiError ? error.message : 'Не удалось загрузить данные рейса'}</p><button onClick={() => { flight.refetch(); seats.refetch(); tariffs.refetch(); }}>Повторить</button></section>;
  if (!flight.data || !seats.data || !tariffs.data) return <p role="status">Загружаем рейс…</p>;

  const details = flight.data;
  const map = seats.data;
  const tariff = tariffs.data.find((item) => item.id === tariffId);
  const selectedSeats = selected
    .map((seatId) => map.items.find((seat) => seat.id === seatId))
    .filter((seat) => seat !== undefined)
    .filter((seat) => seat.status === 'AVAILABLE');
  const availableSelection = selectedSeats.map((seat) => seat.id);
  const selectionChanged = availableSelection.length !== selected.length;
  const available = map.items.filter((seat) => seat.status === 'AVAILABLE').length;
  const bookable = (details.status === 'SCHEDULED' || details.status === 'DELAYED') && new Date(details.departureTime).getTime() > Date.now();
  const canSelect = bookable && available >= passengers;
  // Convert the database's two-decimal prices to cents for the displayed total.
  const total = tariff ? (Math.round(Number(details.basePrice) * 100) + Math.round(Number(tariff.additionalPrice) * 100)) * passengers / 100 : null;

  function toggleSeat(seatId: number) {
    setSelected(availableSelection.includes(seatId) ? availableSelection.filter((item) => item !== seatId) : [...availableSelection, seatId]);
  }

  return (
    <section className="flight-detail-page">
      <Link to={back}>← К поиску рейсов</Link>
      <h1>Рейс {details.flightNumber}</h1>
      <article className="flight-result">
        <div className="result-header"><strong>{statusLabels[details.status]}</strong><span>{details.aircraft.model}</span></div>
        <div className="result-route">
          <div><strong>{details.departureAirport.city} ({details.departureAirport.airportCode})</strong><span>{dateFormatter.format(new Date(details.departureTime))}</span><span>{details.departureAirport.name}</span></div>
          <span className="route-arrow" aria-hidden="true">→</span>
          <div><strong>{details.arrivalAirport.city} ({details.arrivalAirport.airportCode})</strong><span>{dateFormatter.format(new Date(details.arrivalTime))}</span><span>{details.arrivalAirport.name}</span></div>
        </div>
        <div className="result-price"><strong>{priceFormatter.format(Number(details.basePrice))}</strong><span>Базовая цена за пассажира</span><span>Свободных мест: {available}</span></div>
      </article>
      <p className="flight-meta">Время вылета и прилёта указано по Минску (UTC+3).</p>
      {!canSelect && <p className="form-error" role="alert">{bookable ? 'Недостаточно свободных мест для выбранного количества пассажиров.' : 'Бронирование этого рейса недоступно.'}</p>}
      <h2>Выберите тариф</h2>
      {tariffs.data.length === 0 ? <p className="catalog-empty">Тарифы пока недоступны.</p> : <div className="tariff-options" role="group" aria-label="Тарифы">
        {tariffs.data.map((item) => <label className={`tariff-option${tariffId === item.id ? ' tariff-selected' : ''}`} key={item.id}>
          <input type="radio" name="tariff" checked={tariffId === item.id} disabled={!canSelect} onChange={() => setTariffId(item.id)} />
          <strong>{item.name}</strong><span>{item.description}</span><span>Багаж: {item.includedBaggageKg} кг</span>
          <strong>{priceFormatter.format(Number(details.basePrice) + Number(item.additionalPrice))} за пассажира</strong>
        </label>)}
      </div>}
      <h2>Выберите места</h2>
      <div className="seat-section">
        <div className="seat-toolbar"><p>Выбрано {availableSelection.length} из {passengers}</p><button type="button" className="secondary-button" disabled={seats.isFetching || flight.isFetching} onClick={() => { seats.refetch(); flight.refetch(); }}>Обновить места</button></div>
        <div className="seat-legend"><span><i className="seat-available" /> Свободно</span><span><i className="seat-selected" /> Выбрано</span><span><i className="seat-occupied" /> Недоступно</span></div>
        {selectionChanged && <p className="form-error" role="alert">Некоторые выбранные места стали недоступны. Выберите другие.</p>}
        <SeatSelection map={map} selected={availableSelection} limit={passengers} disabled={!canSelect} onToggle={toggleSeat} />
        <p className="flight-meta">Выбор сохраняется на этой странице. Места резервируются при оформлении заказа.</p>
      </div>
      <div className="booking-summary">
        <h2>Ваш выбор</h2>
        <p>Пассажиров: {passengers} · Тариф: {tariff?.name ?? 'не выбран'}</p>
        <p>Места: {selectedSeats.map((seat) => seat.seatNumber).join(', ') || 'не выбраны'}</p>
        <strong>Стоимость перелёта: {total === null ? 'выберите тариф' : priceFormatter.format(total)}</strong>
        {canSelect && tariff && selectedSeats.length === passengers && <p><Link className="primary-link" to={`/flights/${id}/booking?${new URLSearchParams({ tariff: String(tariff.id), seats: availableSelection.join(',') })}`}>Продолжить оформление</Link></p>}
      </div>
    </section>
  );
}
