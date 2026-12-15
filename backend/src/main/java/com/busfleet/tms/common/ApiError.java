package com.busfleet.tms.common;

/** The JSON error body used by every API response: {@code {"code": "...", "message": "..."}}. */
public record ApiError(String code, String message) {

	public static ApiError of(ErrorCode code, String message) {
		return new ApiError(code.name(), message);
	}
}
