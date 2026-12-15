package com.busfleet.tms.booking;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import java.util.regex.Pattern;

/** Bangladesh mobile numbers: stored and compared as 11 digits starting 01[3-9]. */
public final class PhoneNumbers {

	private static final Pattern MOBILE = Pattern.compile("^01[3-9]\\d{8}$");

	private PhoneNumbers() {
	}

	/** A Bangla keyboard sends U+09E6..U+09EF; map them to 0-9 before validating. */
	private static String asciiDigits(String s) {
		StringBuilder out = new StringBuilder(s.length());
		for (char c : s.toCharArray()) {
			out.append(c >= '\u09E6' && c <= '\u09EF' ? (char) ('0' + (c - '\u09E6')) : c);
		}
		return out.toString();
	}

	public static String normalise(String raw) {
		String s = raw == null ? "" : asciiDigits(raw).replaceAll("[\\s-]", "");
		if (s.startsWith("+880")) {
			s = "0" + s.substring(4);
		}
		else if (s.startsWith("880")) {
			s = "0" + s.substring(3);
		}
		if (!MOBILE.matcher(s).matches()) {
			throw new ApiException(ErrorCode.VALIDATION, "Invalid mobile number");
		}
		return s;
	}
}
