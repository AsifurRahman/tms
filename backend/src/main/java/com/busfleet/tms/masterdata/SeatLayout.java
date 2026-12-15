package com.busfleet.tms.masterdata;

import java.util.UUID;

public record SeatLayout(UUID id, String name, int rows, int cols) {
}
