package com.busfleet.tms.booking;

import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TicketController {

	private final TicketService service;

	public TicketController(TicketService service) {
		this.service = service;
	}

	@PostMapping("/api/v1/tickets")
	@ResponseStatus(HttpStatus.CREATED)
	Ticket sell(@Valid @RequestBody TicketService.SellRequest req) {
		return service.sell(req);
	}

	@GetMapping("/api/v1/tickets/{id}")
	Ticket get(@PathVariable UUID id) {
		return service.get(id);
	}

	@GetMapping("/api/v1/tickets")
	Ticket byNumber(@RequestParam String ticketNo) {
		return service.getByNo(ticketNo);
	}
}
