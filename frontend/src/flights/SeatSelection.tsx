import type { SeatMap } from './api';

interface SeatSelectionProps {
  map: SeatMap;
  selected: number[];
  limit: number;
  disabled: boolean;
  onToggle: (id: number) => void;
}

export default function SeatSelection({ map, selected, limit, disabled, onToggle }: SeatSelectionProps) {
  const seats = new Map(map.items.map((seat) => [seat.seatNumber, seat]));
  const columns = map.seatLayout.split('');
  const template = `2rem ${columns.map((column) => column === '|' ? '1.25rem' : '2.7rem').join(' ')}`;
  return (
    <div className="seat-map-scroll">
      <div className="seat-map" style={{ gridTemplateColumns: template }} aria-label="Схема салона">
        <span aria-hidden="true" />
        {columns.map((letter, index) => <span className="seat-column" key={index}>{letter === '|' ? '' : letter}</span>)}
        {Array.from({ length: map.rowCount }, (_, index) => index + 1).map((row) => [
          <span className="seat-row-number" key={`row-${row}`}>{row}</span>,
          ...columns.map((letter, index) => {
            const key = `${row}-${index}`;
            const seat = seats.get(`${row}${letter}`);
            if (letter === '|' || !seat) return <span key={key} aria-hidden="true" />;
            const isSelected = selected.includes(seat.id);
            const available = seat.status === 'AVAILABLE';
            const label = available ? isSelected ? 'выбрано' : 'свободно' : seat.status === 'RESERVED' ? 'зарезервировано' : 'занято';
            return <button key={key} type="button" className={`seat ${available ? isSelected ? 'seat-selected' : 'seat-available' : 'seat-occupied'}`}
              aria-label={`Место ${seat.seatNumber}, ${label}`} aria-pressed={isSelected && available}
              disabled={disabled || !available || (!isSelected && selected.length >= limit)}
              onClick={() => onToggle(seat.id)}>{letter}</button>;
          }),
        ])}
      </div>
    </div>
  );
}
