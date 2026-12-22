import type { FormEvent } from 'react';
import { ApiError } from '../../api/client';
import type { CatalogItem } from '../api';
import type { Flight, FlightInput } from './api';

type FlightFormValues = Record<keyof FlightInput, string>;

export interface FlightEditor {
  id: number | null;
  values: FlightFormValues;
  original: FlightFormValues | null;
  hasBookings: boolean;
}

interface FlightFormProps {
  editor: FlightEditor;
  airports: CatalogItem[];
  aircrafts: CatalogItem[];
  saving: boolean;
  error: Error | null;
  onChange: (field: keyof FlightFormValues, value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function createFlightEditor(flight?: Flight): FlightEditor {
  const values: FlightFormValues = flight ? {
    flightNumber: flight.flightNumber,
    departureAirportId: String(flight.departureAirportId),
    arrivalAirportId: String(flight.arrivalAirportId),
    aircraftId: String(flight.aircraftId),
    departureTime: localDateTime(flight.departureTime),
    arrivalTime: localDateTime(flight.arrivalTime),
    basePrice: flight.basePrice,
  } : {
    flightNumber: '',
    departureAirportId: '',
    arrivalAirportId: '',
    aircraftId: '',
    departureTime: '',
    arrivalTime: '',
    basePrice: '',
  };
  return { id: flight?.id ?? null, values, original: flight ? values : null, hasBookings: Boolean(flight?._count.bookings) };
}

export function flightChanges(editor: FlightEditor): Partial<FlightInput> {
  const values = editor.values;
  const input: FlightInput = {
    flightNumber: values.flightNumber,
    departureAirportId: Number(values.departureAirportId),
    arrivalAirportId: Number(values.arrivalAirportId),
    aircraftId: Number(values.aircraftId),
    departureTime: new Date(values.departureTime).toISOString(),
    arrivalTime: new Date(values.arrivalTime).toISOString(),
    basePrice: values.basePrice,
  };

  if (!editor.original) return input;
  const original = editor.original;
  return Object.fromEntries(Object.entries(input).filter(([key]) => {
    const field = key as keyof FlightFormValues;
    return values[field] !== original[field];
  }));
}

export default function FlightForm({ editor, airports, aircrafts, saving, error, onChange, onSubmit, onCancel }: FlightFormProps) {
  const values = editor.values;
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {};
  const lockedRoute = saving || editor.hasBookings;
  const airportOptions = airports.map((airport) => (
    <option key={airport.id} value={airport.id}>{airport.airportCode} – {airport.city}, {airport.name}</option>
  ));

  function fieldError(field: keyof FlightFormValues) {
    return fieldErrors[field] && <span className="field-error">{fieldErrors[field][0]}</span>;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!saving) onSubmit();
  }

  return (
    <section className="catalog-form" aria-labelledby="flight-form-title">
      <h2 id="flight-form-title">{editor.id === null ? 'Создать рейс' : 'Редактировать рейс'}</h2>
      {editor.hasBookings && <p className="flight-hint">Для рейса с бронированиями изменение маршрута и самолёта недоступно.</p>}
      <form onSubmit={handleSubmit}>
        <div className="catalog-fields">
          <label>
            Номер рейса
            <input required value={values.flightNumber} onChange={(event) => onChange('flightNumber', event.target.value)} placeholder="SB102" maxLength={20} disabled={saving} />
            {fieldError('flightNumber')}
          </label>
          <label>
            Самолёт
            <select required disabled={lockedRoute} value={values.aircraftId} onChange={(event) => onChange('aircraftId', event.target.value)}>
              <option value="">Выберите самолёт</option>
              {aircrafts.map((aircraft) => <option key={aircraft.id} value={aircraft.id}>{aircraft.registrationNumber} – {aircraft.model}</option>)}
            </select>
            {fieldError('aircraftId')}
          </label>
          <label>
            Аэропорт вылета
            <select required disabled={lockedRoute} value={values.departureAirportId} onChange={(event) => onChange('departureAirportId', event.target.value)}>
              <option value="">Выберите аэропорт</option>
              {airportOptions}
            </select>
            {fieldError('departureAirportId')}
          </label>
          <label>
            Аэропорт прилёта
            <select required disabled={lockedRoute} value={values.arrivalAirportId} onChange={(event) => onChange('arrivalAirportId', event.target.value)}>
              <option value="">Выберите аэропорт</option>
              {airportOptions}
            </select>
            {fieldError('arrivalAirportId')}
          </label>
          <label>
            Время вылета
            <input type="datetime-local" step="1" required disabled={saving} value={values.departureTime} onChange={(event) => onChange('departureTime', event.target.value)} />
            {fieldError('departureTime')}
          </label>
          <label>
            Время прилёта
            <input type="datetime-local" step="1" required disabled={saving} value={values.arrivalTime} onChange={(event) => onChange('arrivalTime', event.target.value)} />
            {fieldError('arrivalTime')}
          </label>
          <label>
            Базовая стоимость (USD)
            <input type="number" min="0" step="0.01" required disabled={saving} value={values.basePrice} onChange={(event) => onChange('basePrice', event.target.value)} />
            {fieldError('basePrice')}
          </label>
        </div>
        <p className="flight-hint">Дата и время указаны в часовом поясе устройства.</p>
        {error && <p className="form-error" role="alert">{error instanceof ApiError ? error.message : 'Не удалось сохранить рейс'}</p>}
        <div className="catalog-actions">
          <button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
          <button type="button" className="secondary-button" onClick={onCancel} disabled={saving}>Отмена</button>
        </div>
      </form>
    </section>
  );
}
