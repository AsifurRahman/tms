package com.busfleet.tms.tenant;

import java.util.UUID;

public record TenantSettings(UUID tenantId, String name, String ticketPrefix, boolean segmentResaleEnabled,
		int holdMinutes, int quotaCutoffMinutes, long refundApprovalLimitPoisha, boolean isDemo) {
}
