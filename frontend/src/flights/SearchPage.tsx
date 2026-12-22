import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import type { FormEvent } from 'react';
import { ApiError } from '../api/client';
import { searchFlights } from './api';
import SearchForm from './SearchForm';

const timeFormatter = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Minsk', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const priceFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const hasSearch = Boolean(params.get('from') && params.get('to') && params.get('date'));
  const flights = useQuery({ queryKey: ['flight-search', query], queryFn: ({ signal }) => searchFlights(query, signal), enabled: hasSearch });

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = new URLSearchParams(params);
    for (const [key, value] of data) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    setParams(next);
  }

  return (
    <section className="flight-search-page">
      <h1>Поиск рейсов</h1>
      <SearchForm key={[params.get('from'), params.get('to'), params.get('date'), params.get('passengers')].join('|')} params={params} />
      {hasSearch && <>
        <h2>Результаты поиска</h2>
        <form className="search-form search-filters" key={query} onSubmit={applyFilters}>
          <div className="search-fields">
            <label>Цена до<input name="maxPrice" type="number" min="0" max="9999999999.99" step="0.01" defaultValue={params.get('maxPrice') ?? ''} /></label>
            <label>Вылет с<input name="departureFrom" type="time" defaultValue={params.get('departureFrom') ?? ''} /></label>
            <label>Вылет до<input name="departureTo" type="time" defaultValue={params.get('departureTo') ?? ''} /></label>
            <label>Сортировка<select name="sort" defaultValue={params.get('sort') ?? 'departure-asc'}>
              <option value="departure-asc">Ранний вылет</option><option value="departure-desc">Поздний вылет</option>
              <option value="price-asc">Сначала дешевле</option><option value="price-desc">Сначала дороже</option>
            </select></label>
          </div>
          <button>Применить</button>
          <button type="button" className="secondary-button" onClick={() => {
            const next = new URLSearchParams(params);
            for (const key of ['maxPrice', 'departureFrom', 'departureTo', 'sort']) next.delete(key);
            setParams(next);
          }}>Сбросить</button>
        </form>
        <p className="flight-meta">Время вылета и прилёта указано по Минску (UTC+3). Цена за одного пассажира.</p>
        {flights.isPending ? <p role="status">Ищем рейсы…</p> : flights.isError ? <div role="alert">
          <p className="form-error">{flights.error instanceof ApiError ? flights.error.message : 'Не удалось найти рейсы'}</p>
          <button className="secondary-button" onClick={() => flights.refetch()}>Повторить</button>
        </div> : flights.data?.length === 0 ? <p className="catalog-empty">Подходящих рейсов нет. Измените дату или параметры поиска.</p> : <div className="flight-results">
          {flights.data?.map((flight) => <article key={flight.id} className="flight-result">
            <div className="result-header"><strong>{flight.flightNumber}</strong><span>{flight.aircraft.model}{flight.status === 'DELAYED' && ' · Задержан'}</span></div>
            <div className="result-route">
              <div><strong>{timeFormatter.format(new Date(flight.departureTime))}</strong><span>{flight.departureAirport.city} ({flight.departureAirport.airportCode})</span></div>
              <span className="route-arrow" aria-hidden="true">→</span>
              <div><strong>{timeFormatter.format(new Date(flight.arrivalTime))}</strong><span>{flight.arrivalAirport.city} ({flight.arrivalAirport.airportCode})</span></div>
            </div>
            <div className="result-price"><strong>{priceFormatter.format(Number(flight.basePrice))}</strong><span>Свободных мест: {flight.availableSeats}</span><Link className="primary-link" to={`/flights/${flight.id}?passengers=${params.get('passengers') ?? '1'}`} state={{ search: query }}>Выбрать рейс</Link></div>
          </article>)}
        </div>}
      </>}
    </section>
  );
}
