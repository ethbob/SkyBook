import type { Country } from '../bookings/api';
import type { PassengerIdentity } from './api';

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });

interface Props {
  value: PassengerIdentity;
  countries: Country[];
  onChange: (update: Partial<PassengerIdentity>) => void;
  minimumExpiry?: string;
}

export default function PassengerIdentityFields({ value, countries, onChange, minimumExpiry }: Props) {
  return <div className="catalog-fields">
    <label>Имя как в паспорте<input required maxLength={80} value={value.firstName} onChange={(event) => onChange({ firstName: event.target.value })} /></label>
    <label>Фамилия как в паспорте<input required maxLength={80} value={value.lastName} onChange={(event) => onChange({ lastName: event.target.value })} /></label>
    <label>Дата рождения<input type="date" required max={dateFormat.format(new Date())} value={value.birthDate} onChange={(event) => onChange({ birthDate: event.target.value })} /></label>
    <label>Гражданство<select required value={value.nationality} onChange={(event) => onChange({ nationality: event.target.value })}>
      <option value="">Выберите страну</option>
      {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
    </select></label>
    <label>Номер паспорта<input required minLength={3} maxLength={30} pattern="[A-Za-z0-9]{3,30}" value={value.passportNumber} onChange={(event) => onChange({ passportNumber: event.target.value.toUpperCase() })} /></label>
    <label>Срок действия паспорта<input type="date" required min={minimumExpiry ?? (value.birthDate || undefined)} value={value.passportExpiryDate} onChange={(event) => onChange({ passportExpiryDate: event.target.value })} /></label>
  </div>;
}
