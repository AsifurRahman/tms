package com.busfleet.tms.booking;

import java.util.List;
import java.util.UUID;

public record SeatMap(UUID tripId, int fromSeq, int toSeq, List<SeatState> seats) {

	public enum State {
		FREE, HELD_BY_ME, HELD, SOLD
	}

	public record SeatState(String seatNo, State state) {
	}
}
