package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Locale;
import org.junit.jupiter.api.Test;

class TicketNumbersTest {

	@Test
	void numberIsAsciiUnderBengaliDefaultLocale() {
		Locale original = Locale.getDefault();
		try {
			Locale.setDefault(Locale.forLanguageTag("bn-BD"));
			assertThat(TicketNumbers.format("DP", 1)).isEqualTo("DP-000001");
		}
		finally {
			Locale.setDefault(original);
		}
	}
}
