package com.busfleet.tms.booking;

import java.time.Instant;
import java.util.UUID;

public record Ticket(UUID id, String ticketNo, UUID tripId, String seatNo, int fromSeq, int toSeq,
		String boardingStop, String droppingStop, Instant boardingDepartsAt, String passengerName,
		String passengerPhone, long farePoisha, String counterName, Instant soldAt, String status) {
}
