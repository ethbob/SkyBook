import { randomInt } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { CatalogConflict, CatalogValidationError } from '../catalog/crud.js';
import { notifyBookingChanged, notifyFlightChanged, notifyUser } from '../notifications/realtime.js';
import type { BookingInput } from './validation.js';
import type { BookingAccess, BookingOwner } from './access.js';

const reservationMinutes = 15;
const transactionOptions = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
const moneyLimit = new Prisma.Decimal('9999999999.99');
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Minsk' });

export const bookingSelect = {
  id: true, bookingCode: true, guestEmail: true, status: true, totalPrice: true, expiresAt: true, createdAt: true, ticketEmailStatus: true,
  flight: { select: { id: true, flightNumber: true, departureTime: true, arrivalTime: true,
    departureAirport: { select: { city: true, airportCode: true } },
    arrivalAirport: { select: { city: true, airportCode: true } },
  } },
  tariff: { select: { name: true } },
  payments: { select: { status: true, amount: true, paidAt: true, refundedAt: true, refundRequestedAt: true, refundAmount: true, stripeRefundId: true }, orderBy: { id: 'desc' } },
  passengers: { select: { id: true, firstName: true, lastName: true, ticketPrice: true,
    seat: { select: { seatNumber: true } },
    ticket: { select: { ticketNumber: true } },
    bookingServices: { select: { quantity: true, price: true, service: { select: { name: true } } } },
  }, orderBy: { id: 'asc' } },
} satisfies Prisma.BookingSelect;

function generateBookingCode() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
}

export function listBookings(userId: number) {
  return prisma.booking.findMany({ where: { userId }, select: bookingSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
}

export function findBooking(access: BookingAccess, id: number) {
  return prisma.booking.findFirst({ where: { id, ...access }, select: bookingSelect });
}

export async function createBooking(owner: BookingOwner, input: BookingInput) {
  // Retry only collisions of the randomly generated booking code.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const item = await prisma.$transaction(async (transaction) => {
        const flight = await transaction.flight.findUnique({ where: { id: input.flightId } });
        const tariff = await transaction.tariff.findUnique({ where: { id: input.tariffId } });
        const now = new Date();
        if (!flight || !tariff) throw new CatalogConflict('Рейс или тариф больше недоступен');
        if (!['SCHEDULED', 'DELAYED'].includes(flight.status) || flight.departureTime <= now) {
          throw new CatalogConflict('Бронирование рейса недоступно');
        }
        const seatIds = input.passengers.map((passenger) => passenger.seatId);
        const availableSeats = await transaction.flightSeat.count({ where: { id: { in: seatIds }, flightId: flight.id, status: 'AVAILABLE' } });
        if (availableSeats !== seatIds.length) throw new CatalogConflict('Одно или несколько мест уже недоступны. Выберите другие места.');

        const serviceIds = [...new Set(input.passengers.flatMap((passenger) => passenger.services.map((service) => service.serviceId)))];
        const services = await transaction.service.findMany({ where: { id: { in: serviceIds } } });
        if (services.length !== serviceIds.length) throw new CatalogConflict('Одна или несколько услуг больше недоступны');
        const flightDate = dateFormat.format(flight.departureTime);
        const today = dateFormat.format(now);
        const ticketPrice = flight.basePrice.add(tariff.additionalPrice);
        let totalPrice = new Prisma.Decimal(0);
        const passengers = input.passengers.map((passenger, index) => {
          if (passenger.birthDate > today || passenger.passportExpiryDate < flightDate || passenger.passportExpiryDate < passenger.birthDate) {
            throw new CatalogValidationError({ passengers: [`Проверьте даты рождения и срока действия паспорта пассажира ${index + 1}`] });
          }
          const bookingServices = passenger.services.map((selected) => {
            const service = services.find((item) => item.id === selected.serviceId)!;
            totalPrice = totalPrice.add(service.price.mul(selected.quantity));
            return { serviceId: service.id, quantity: selected.quantity, price: service.price };
          });
          totalPrice = totalPrice.add(ticketPrice);
          return { passenger, bookingServices };
        });
        if (totalPrice.gt(moneyLimit)) throw new CatalogValidationError({ passengers: ['Стоимость заказа превышает допустимую сумму'] });
        const booking = await transaction.booking.create({ data: {
          bookingCode: generateBookingCode(), ...owner, flightId: flight.id, tariffId: tariff.id, totalPrice,
          expiresAt: new Date(now.getTime() + reservationMinutes * 60_000), createdAt: now,
        } });
        for (const { passenger, bookingServices } of passengers) {
          const { seatId, services: _services, birthDate, passportExpiryDate, ...identity } = passenger;
          const record = await transaction.passenger.create({ data: {
            ...identity, bookingId: booking.id, birthDate: new Date(birthDate), passportExpiryDate: new Date(passportExpiryDate), ticketPrice,
            bookingServices: { create: bookingServices },
          } });
          const reserved = await transaction.flightSeat.updateMany({
            where: { id: seatId, flightId: flight.id, status: 'AVAILABLE', passengerId: null },
            data: { status: 'RESERVED', passengerId: record.id },
          });
          if (reserved.count !== 1) throw new CatalogConflict('Место уже недоступно. Выберите другое место.');
        }
        if (owner.userId !== null) {
          await transaction.notification.create({ data: {
            userId: owner.userId,
            message: `Бронирование ${booking.bookingCode} создано. Места зарезервированы на 15 минут — оплатите заказ до истечения срока резерва.`,
          } });
        }
        return transaction.booking.findUniqueOrThrow({ where: { id: booking.id }, select: bookingSelect });
      }, transactionOptions);
      notifyFlightChanged(input.flightId);
      notifyBookingChanged(owner.userId);
      if (owner.userId !== null) notifyUser(owner.userId);
      return item;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && Array.isArray(error.meta?.target) && error.meta.target.includes('bookingCode')) continue;
      throw error;
    }
  }
  throw new CatalogConflict('Не удалось создать код бронирования. Повторите попытку.');
}

export async function cancelBooking(access: BookingAccess, id: number) {
  const result = await prisma.$transaction(async (transaction) => {
    const booking = await transaction.booking.findFirst({ where: { id, ...access }, include: { payments: true } });
    if (!booking) return null;
    let notificationCreated = false;
    if (booking.status === 'PENDING') {
      await transaction.booking.update({ where: { id }, data: { status: 'CANCELLED' } });
      await transaction.flightSeat.updateMany({
        where: { status: 'RESERVED', passenger: { bookingId: id } }, data: { status: 'AVAILABLE', passengerId: null },
      });
      if (booking.userId !== null) {
        await transaction.notification.create({ data: {
          userId: booking.userId, message: `Бронирование ${booking.bookingCode} отменено. Места освобождены.`,
        } });
        notificationCreated = true;
      }
    } else if (booking.status === 'CONFIRMED') {
      const payment = booking.payments.find((item) => item.status === 'SUCCEEDED');
      if (!payment?.stripePaymentId) throw new CatalogConflict('Подтверждённый платёж не найден');
      // Keep the reservation and tickets valid until Stripe confirms the refund.
      if (!payment.refundRequestedAt) {
        await transaction.payment.update({ where: { id: payment.id }, data: {
          refundRequestedAt: new Date(),
          refundAmount: payment.amount.mul('0.75').toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
          stripeRefundId: null,
        } });
        if (booking.userId !== null) {
          await transaction.notification.create({ data: {
            userId: booking.userId, message: `Запрос на возврат средств по бронированию ${booking.bookingCode} принят. Ожидается подтверждение Stripe.`,
          } });
          notificationCreated = true;
        }
      }
    } else if (booking.status !== 'CANCELLED') {
      throw new CatalogConflict('Срок резервирования уже истёк');
    }
    const item = await transaction.booking.findUniqueOrThrow({ where: { id }, select: bookingSelect });
    return { item, userId: booking.userId, released: booking.status === 'PENDING', notificationCreated };
  }, transactionOptions);
  if (!result) return null;
  if (result.released) notifyFlightChanged(result.item.flight.id);
  notifyBookingChanged(result.userId);
  if (result.notificationCreated && result.userId !== null) notifyUser(result.userId);
  return result.item;
}

export async function expireBookings() {
  const expired = await prisma.booking.findMany({ where: { status: 'PENDING', expiresAt: { lte: new Date() } }, select: { id: true, flightId: true, userId: true, bookingCode: true } });
  for (const { id, flightId, userId, bookingCode } of expired) {
    try {
      const changed = await prisma.$transaction(async (transaction) => {
        const changed = await transaction.booking.updateMany({ where: { id, status: 'PENDING', expiresAt: { lte: new Date() } }, data: { status: 'EXPIRED' } });
        if (changed.count === 0) return false;
        await transaction.flightSeat.updateMany({
          where: { status: 'RESERVED', passenger: { bookingId: id } }, data: { status: 'AVAILABLE', passengerId: null },
        });
        if (userId !== null) {
          await transaction.notification.create({ data: {
            userId, message: `Срок бронирования ${bookingCode} истёк. Места освобождены, выберите рейс заново.`,
          } });
        }
        return true;
      }, transactionOptions);
      if (changed) {
        notifyFlightChanged(flightId);
        notifyBookingChanged(userId);
        if (userId !== null) notifyUser(userId);
      }
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')) throw error;
      // A concurrent payment or reservation update will be rechecked on the next pass.
    }
  }
}

export function startBookingExpiry() {
  let running = false;
  async function check() {
    if (running) return;
    running = true;
    try { await expireBookings(); } catch (error) { console.error('Booking expiry:', error instanceof Error ? error.name : 'Unknown error'); }
    finally { running = false; }
  }
  void check();
  setInterval(check, 5000).unref();
}
