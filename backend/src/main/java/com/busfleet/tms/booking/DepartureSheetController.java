package com.busfleet.tms.booking;

import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DepartureSheetController {

	private final DepartureSheetService service;

	public DepartureSheetController(DepartureSheetService service) {
		this.service = service;
	}

	@GetMapping("/api/v1/trips/{id}/departure-sheet")
	DepartureSheet sheet(@PathVariable UUID id) {
		return service.sheet(id);
	}
}
