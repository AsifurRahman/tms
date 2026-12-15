package com.busfleet.tms.masterdata;

import java.util.UUID;

public record Bus(UUID id, String registrationNo, UUID layoutId, BusType busType) {
}
