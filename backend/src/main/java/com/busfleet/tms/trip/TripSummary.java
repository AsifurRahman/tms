package com.busfleet.tms.trip;

import com.busfleet.tms.masterdata.BusType;
import com.busfleet.tms.masterdata.TripStatus;
import java.time.Instant;
import java.util.UUID;

public record TripSummary(UUID id, String routeName, Instant departsAt, String busRegistrationNo, BusType busType,
		TripStatus status, int seatsTotal, int seatsSold) {
}
