package com.busfleet.tms.masterdata;

import java.util.UUID;

public record Seat(UUID layoutId, String seatNo, int rowNo, int colNo) {
}
