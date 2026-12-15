package com.busfleet.tms.support;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

/** Test clock whose time can be set and advanced. */
public class MutableClock extends Clock {

	private volatile Instant instant;
	private final ZoneId zone;

	public MutableClock(Instant initial) {
		this(initial, ZoneOffset.UTC);
	}

	private MutableClock(Instant initial, ZoneId zone) {
		this.instant = initial;
		this.zone = zone;
	}

	public synchronized void set(Instant newInstant) {
		this.instant = newInstant;
	}

	public synchronized void advance(Duration duration) {
		this.instant = this.instant.plus(duration);
	}

	@Override
	public ZoneId getZone() {
		return zone;
	}

	@Override
	public Clock withZone(ZoneId zone) {
		return new MutableClock(instant, zone);
	}

	@Override
	public Instant instant() {
		return instant;
	}
}
