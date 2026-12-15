package com.busfleet.tms.sms;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Default gateway for the demo: logs the message and reports success at no cost. */
@Component
public class FakeSmsGateway implements SmsGateway {

	private static final Logger log = LoggerFactory.getLogger(FakeSmsGateway.class);

	@Override
	public String provider() {
		return "fake";
	}

	@Override
	public SmsResult send(String phone, String body) {
		log.info("Fake SMS to {}: {}", phone, body);
		return new SmsResult(true, 0);
	}
}
