package com.busfleet.tms.booking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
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

	/** {@code reason} is optional. */
	public record CancelRequest(@Size(max = 200) String reason) {
	}

	private final TicketService service;
	private final CancellationService cancellation;

	public TicketController(TicketService service, CancellationService cancellation) {
		this.service = service;
		this.cancellation = cancellation;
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

	@PostMapping("/api/v1/tickets/{id}/cancel")
	Refund cancel(@PathVariable UUID id, @Valid @RequestBody(required = false) CancelRequest req) {
		return cancellation.cancel(id, req == null ? null : req.reason());
	}

	@GetMapping("/api/v1/tickets")
	Ticket byNumber(@RequestParam String ticketNo) {
		return service.getByNo(ticketNo);
	}
}
