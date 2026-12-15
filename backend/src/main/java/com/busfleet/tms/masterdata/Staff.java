package com.busfleet.tms.masterdata;

import java.util.UUID;

public record Staff(UUID id, String name, String phone, StaffType type, String licenceNo) {

	public enum StaffType {
		DRIVER, SUPERVISOR, HELPER
	}
}
