package com.busfleet.tms.common;

import org.springframework.http.HttpStatus;

public enum ErrorCode {

	SEAT_TAKEN(HttpStatus.CONFLICT),
	HOLD_NOT_YOURS(HttpStatus.CONFLICT),
	HOLD_NOT_ACTIVE(HttpStatus.CONFLICT),
	SALES_CLOSED(HttpStatus.CONFLICT),
	TRIP_DEPARTED(HttpStatus.CONFLICT),
	ALREADY_CANCELLED(HttpStatus.CONFLICT),
	ALREADY_CORRECTED(HttpStatus.CONFLICT),
	INVALID_SEGMENT(HttpStatus.BAD_REQUEST),
	VALIDATION(HttpStatus.BAD_REQUEST),
	NOT_FOUND(HttpStatus.NOT_FOUND),
	FORBIDDEN(HttpStatus.FORBIDDEN),
	UNAUTHORIZED(HttpStatus.UNAUTHORIZED),
	INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR);

	private final HttpStatus status;

	ErrorCode(HttpStatus status) {
		this.status = status;
	}

	public HttpStatus status() {
		return status;
	}
}
