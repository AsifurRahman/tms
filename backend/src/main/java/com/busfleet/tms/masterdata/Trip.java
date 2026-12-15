package com.busfleet.tms.masterdata;

import java.time.Instant;
import java.util.UUID;

public record Trip(UUID id, UUID routeId, UUID busId, Instant departsAt, UUID driverStaffId,
		UUID supervisorStaffId, TripStatus status) {
}
