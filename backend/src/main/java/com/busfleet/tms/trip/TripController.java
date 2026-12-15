package com.busfleet.tms.trip;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips")
public class TripController {

	private final TripQueries queries;
	private final Clock clock;

	public TripController(TripQueries queries, Clock clock) {
		this.queries = queries;
		this.clock = clock;
	}

	@GetMapping
	List<TripSummary> list(@RequestParam(required = false) String date) {
		return queries.listByDhakaDate(parse(date));
	}

	@GetMapping("/{id}")
	TripDetail detail(@PathVariable UUID id) {
		return queries.detail(id);
	}

	private LocalDate parse(String date) {
		if (date == null || date.isBlank()) {
			return LocalDate.now(clock.withZone(TripQueries.DHAKA));
		}
		try {
			return LocalDate.parse(date);
		}
		catch (DateTimeParseException e) {
			throw new ApiException(ErrorCode.VALIDATION, "date must be YYYY-MM-DD");
		}
	}
}
