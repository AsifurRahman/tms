package com.busfleet.tms.sms;

public interface SmsGateway {

	record SmsResult(boolean ok, long costPoisha) {
	}

	/** Short provider name recorded in sms_log. */
	String provider();

	SmsResult send(String phone, String body);
}
