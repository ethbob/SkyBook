import PDFDocument from 'pdfkit';
import type { Prisma } from '@prisma/client';
import type { bookingSelect } from '../bookings/service.js';

type Booking = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;
const fontDirectory = process.platform === 'darwin' ? '/System/Library/Fonts/Supplemental' : '/usr/share/fonts/truetype/dejavu';
const regularFont = `${fontDirectory}/${process.platform === 'darwin' ? 'Arial.ttf' : 'DejaVuSans.ttf'}`;
const boldFont = `${fontDirectory}/${process.platform === 'darwin' ? 'Arial Bold.ttf' : 'DejaVuSans-Bold.ttf'}`;
const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Minsk' });
const moneyFormatter = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD' });

export function generateTicketPdf(booking: Booking): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const document = new PDFDocument({ size: 'A4', margin: 44, autoFirstPage: false, info: { Title: `SkyBook ${booking.bookingCode}`, Author: 'SkyBook' } });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.registerFont('regular', regularFont);
    document.registerFont('bold', boldFont);

    function field(label: string, value: string) {
      document.font('regular').fontSize(10).fillColor('#526579').text(label);
      document.font('bold').fontSize(14).fillColor('#17283d').text(value).moveDown(0.7);
    }

    for (const [index, passenger] of booking.passengers.entries()) {
      if (!passenger.ticket || !passenger.seat) throw new Error('Ticket or seat missing');
      document.addPage();
      document.rect(0, 0, document.page.width, 126).fill('#184d86');
      document.font('bold').fontSize(28).fillColor('#ffffff').text('SkyBook', 44, 35);
      document.font('regular').fontSize(15).text('Электронный билет', 44, 77);
      document.fontSize(10).text(`${index + 1} / ${booking.passengers.length}`, 44, 98);
      document.y = 148;
      field('Пассажир', `${passenger.firstName} ${passenger.lastName}`);
      field('Номер электронного билета', passenger.ticket.ticketNumber);
      field('Код бронирования', booking.bookingCode);
      field('Рейс', booking.flight.flightNumber);
      field('Отправление', `${booking.flight.departureAirport.city} (${booking.flight.departureAirport.airportCode})\n${dateFormatter.format(booking.flight.departureTime)}`);
      field('Прибытие', `${booking.flight.arrivalAirport.city} (${booking.flight.arrivalAirport.airportCode})\n${dateFormatter.format(booking.flight.arrivalTime)}`);
      field('Место и тариф', `${passenger.seat.seatNumber} · ${booking.tariff.name}`);
      const extras = passenger.bookingServices.reduce((total, service) => total + Number(service.price) * service.quantity, 0);
      field('Стоимость билета с услугами', moneyFormatter.format(Number(passenger.ticketPrice) + extras));
      if (passenger.bookingServices.length) {
        document.font('regular').fontSize(10).fillColor('#526579').text(`Дополнительные услуги: ${moneyFormatter.format(extras)}. Подробности указаны в заказе.`).moveDown();
      }
      document.font('regular').fontSize(10).fillColor('#526579').text('Время указано по Минску (UTC+3). Учебный проект SkyBook, тестовый билет.');
    }
    document.end();
  });
}
