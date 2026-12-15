package com.busfleet.tms.trip;

import com.busfleet.tms.masterdata.BusType;
import com.busfleet.tms.masterdata.TripStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record TripDetail(UUID id, String routeName, Instant departsAt, TripStatus status, BusInfo bus,
		List<StopInfo> stops, LayoutInfo layout, boolean segmentResaleEnabled) {

	public record BusInfo(UUID id, String registrationNo, BusType busType) {
	}

	public record StopInfo(int seq, String name, String nameBn, Instant departsAt) {
	}

	public record LayoutInfo(int rows, int cols, List<SeatInfo> seats) {
	}

	public record SeatInfo(String seatNo, int row, int col) {
	}
}
