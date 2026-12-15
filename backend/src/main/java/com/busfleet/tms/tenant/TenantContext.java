package com.busfleet.tms.tenant;

import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/** Thread-bound current tenant, read by {@link TenantTransactionManager} when a transaction begins. */
public final class TenantContext {

	private static final ThreadLocal<UUID> CURRENT = new ThreadLocal<>();

	private TenantContext() {
	}

	public static void set(UUID tenantId) {
		CURRENT.set(tenantId);
	}

	public static Optional<UUID> current() {
		return Optional.ofNullable(CURRENT.get());
	}

	/** The current tenant, or an {@link IllegalStateException} when none is set (never query unfiltered). */
	public static UUID required() {
		return current().orElseThrow(() -> new IllegalStateException("No tenant in context"));
	}

	public static void clear() {
		CURRENT.remove();
	}

	/** Runs {@code work} as the given tenant, then restores the previous value. */
	public static <T> T callAs(UUID tenantId, Supplier<T> work) {
		UUID previous = CURRENT.get();
		CURRENT.set(tenantId);
		try {
			return work.get();
		}
		finally {
			if (previous == null) {
				CURRENT.remove();
			}
			else {
				CURRENT.set(previous);
			}
		}
	}
}
