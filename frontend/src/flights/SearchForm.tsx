import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { getAirports } from './api';

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });

export default function SearchForm({ params = new URLSearchParams() }: { params?: URLSearchParams }) {
  const navigate = useNavigate();
  const airports = useQuery({ queryKey: ['airports'], queryFn: getAirports });
  const [from, setFrom] = useState(params.get('from') ?? '');
  const [to, setTo] = useState(params.get('to') ?? '');
  const [date, setDate] = useState(params.get('date') ?? dateFormat.format(new Date()));
  const [passengers, setPassengers] = useState(params.get('passengers') ?? '1');
  const enoughAirports = (airports.data?.length ?? 0) >= 2;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enoughAirports || !from || !to || from === to) return;
    navigate(`/flights?${new URLSearchParams({ from, to, date, passengers })}`);
  }

  return (
    <form className="search-form" onSubmit={submit}>
      <div className="search-fields">
        <label>Откуда
          <select required disabled={!enoughAirports} value={from} onChange={(event) => {
            setFrom(event.target.value);
            if (event.target.value === to) setTo('');
          }}>
            <option value="">Аэропорт вылета</option>
            {airports.data?.map((airport) => <option key={airport.id} value={airport.airportCode}>{airport.city} ({airport.airportCode})</option>)}
          </select>
        </label>
        <label>Куда
          <select required disabled={!enoughAirports} value={to} onChange={(event) => setTo(event.target.value)}>
            <option value="">Аэропорт прилёта</option>
            {airports.data?.map((airport) => <option key={airport.id} value={airport.airportCode} disabled={airport.airportCode === from}>{airport.city} ({airport.airportCode})</option>)}
          </select>
        </label>
        <label>Дата вылета<input required type="date" min={dateFormat.format(new Date())} value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label>Пассажиры<select value={passengers} onChange={(event) => setPassengers(event.target.value)}>
          {Array.from({ length: 9 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
        </select></label>
      </div>
      {airports.isPending && <p>Загружаем аэропорты…</p>}
      {airports.isError && <p className="form-error" role="alert">Не удалось загрузить аэропорты. <button type="button" className="secondary-button" onClick={() => airports.refetch()}>Повторить</button></p>}
      {airports.isSuccess && !enoughAirports && <p className="catalog-empty">Для поиска рейсов необходимы как минимум два аэропорта. Администратор может добавить их в справочник.</p>}
      {enoughAirports && (!from || !to) && <p className="flight-hint">Выберите аэропорты вылета и прилёта.</p>}
      {from && from === to && <p className="field-error">Выберите разные аэропорты.</p>}
      <button disabled={!enoughAirports || airports.isError || !from || !to || from === to || !date}>Найти рейсы</button>
    </form>
  );
}
