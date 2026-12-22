import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';

export function useRealtime(userId: number | undefined, flightId: number | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!userId && !flightId) return;
    const socket = io({ query: flightId ? { flightId } : {} });
    const refreshFlight = () => {
      if (!flightId) return;
      void queryClient.invalidateQueries({ queryKey: ['flight', flightId] });
      void queryClient.invalidateQueries({ queryKey: ['flight-seats', flightId] });
      void queryClient.invalidateQueries({ queryKey: ['flight-search'] });
    };
    const refreshBookings = () => {
      if (userId) void queryClient.invalidateQueries({ queryKey: ['bookings', userId] });
    };
    const refreshNotifications = () => {
      if (userId) void queryClient.invalidateQueries({ queryKey: ['notifications', userId] });
    };
    socket.on('connect', () => {
      refreshFlight();
      refreshBookings();
      refreshNotifications();
    });
    socket.on('flight:changed', refreshFlight);
    socket.on('booking:changed', refreshBookings);
    socket.on('notification:changed', refreshNotifications);
    return () => { socket.disconnect(); };
  }, [queryClient, userId, flightId]);
}
