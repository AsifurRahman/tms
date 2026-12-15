package com.busfleet.tms.cash;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CashController {

	public record ClosingRequest(@NotNull Long actualPoisha) {
	}

	private final CashService service;

	public CashController(CashService service) {
		this.service = service;
	}

	@GetMapping("/api/v1/cash/position")
	CashPosition position(@RequestParam(required = false) UUID counterId) {
		return service.position(counterId);
	}

	@PostMapping("/api/v1/cash/closings")
	@ResponseStatus(HttpStatus.CREATED)
	CashClosing close(@Valid @RequestBody ClosingRequest req) {
		return service.close(req.actualPoisha());
	}

	@PostMapping("/api/v1/cash/closings/{id}/corrections")
	@ResponseStatus(HttpStatus.CREATED)
	CashClosing correct(@PathVariable UUID id, @Valid @RequestBody ClosingRequest req) {
		return service.correct(id, req.actualPoisha());
	}

	@GetMapping("/api/v1/cash/closings")
	List<CashClosing> closings(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
		return service.closingsOn(date);
	}
}
