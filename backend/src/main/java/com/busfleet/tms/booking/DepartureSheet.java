package com.busfleet.tms.booking;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Printable manifest of a trip: who sits where, takings per counter, and seat-segments still unsold. */
public record DepartureSheet(UUID tripId, String routeName, Instant departsAt, String busRegistrationNo,
		String driverName, String supervisorName, Instant printedAt, List<Line> lines,
		List<CounterTotal> totalsByCounter, int emptySeatSegments, int totalTickets, long totalFarePoisha) {

	public record Line(String seatNo, String passengerName, String passengerPhone, String boardingStop,
			String droppingStop, String counterName, long farePoisha) {
	}

	public record CounterTotal(String counterName, int tickets, long farePoisha) {
	}
}
