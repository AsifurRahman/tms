package com.busfleet.tms.masterdata;

import java.util.UUID;

public record RouteStop(UUID routeId, int seq, String stopName, String stopNameBn, int minutesFromOrigin) {
}
