package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;

import com.busfleet.tms.booking.RefundPolicy.Band;
import com.busfleet.tms.booking.RefundPolicy.RefundQuote;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;

class RefundPolicyTest {

	static final List<Band> SEED = List.of(new Band(1440, null, 90), new Band(120, 1440, 50), new Band(0, 120, 0));

	@Test
	void moreThan24hIs90() {
		assertThat(RefundPolicy.refundFor(45000, Duration.ofHours(30), SEED)).isEqualTo(new RefundQuote(90, 40500));
	}

	@Test
	void bandBoundariesAreInclusiveOfLowerBound() {
		assertThat(RefundPolicy.refundFor(45000, Duration.ofHours(24), SEED).percent()).isEqualTo(90);
		assertThat(RefundPolicy.refundFor(45000, Duration.ofHours(2), SEED).percent()).isEqualTo(50);
		assertThat(RefundPolicy.refundFor(45000, Duration.ofMinutes(119), SEED)).isEqualTo(new RefundQuote(0, 0));
	}

	@Test
	void roundsDownToWholeTaka() {
		assertThat(RefundPolicy.refundFor(35050, Duration.ofHours(3), SEED)).isEqualTo(new RefundQuote(50, 17500));
	}

	@Test
	void noMatchingBandRefundsNothing() {
		assertThat(RefundPolicy.refundFor(45000, Duration.ofHours(3), List.of())).isEqualTo(new RefundQuote(0, 0));
	}
}
