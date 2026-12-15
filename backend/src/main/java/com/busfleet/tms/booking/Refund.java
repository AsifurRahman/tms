package com.busfleet.tms.booking;

import java.time.Instant;
import java.util.UUID;

public record Refund(UUID id, UUID ticketId, String ticketNo, int percent, long amountPoisha, Instant createdAt) {
}
