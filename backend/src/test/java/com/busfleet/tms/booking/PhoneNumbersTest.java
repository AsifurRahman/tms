package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import org.junit.jupiter.api.Test;

class PhoneNumbersTest {

	@Test
	void passengerPhoneIsNormalised() {
		assertThat(PhoneNumbers.normalise("+8801712345678")).isEqualTo("01712345678");
		assertThat(PhoneNumbers.normalise("8801712345678")).isEqualTo("01712345678");
		assertThat(PhoneNumbers.normalise("017-1234-5678")).isEqualTo("01712345678");
		assertThat(PhoneNumbers.normalise(" 01712 345678 ")).isEqualTo("01712345678");
		assertThat(PhoneNumbers.normalise("\u09E6\u09E7\u09ED\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED\u09EE")).isEqualTo("01712345678");
	}

	@Test
	void rejectsLandlineAndShort() {
		for (String bad : new String[] { "0212345678", "0171234567", "", null, "01212345678" }) {
			assertThatThrownBy(() -> PhoneNumbers.normalise(bad)).isInstanceOfSatisfying(ApiException.class,
					e -> assertThat(e.code()).isEqualTo(ErrorCode.VALIDATION));
		}
	}
}
