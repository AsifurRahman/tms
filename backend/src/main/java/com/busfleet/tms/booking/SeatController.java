package com.busfleet.tms.booking;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SeatController {

	record HoldRequest(@NotBlank String seatNo, @NotNull Integer fromSeq, @NotNull Integer toSeq) {
	}

	private final SeatService service;

	public SeatController(SeatService service) {
		this.service = service;
	}

	@GetMapping("/api/v1/trips/{id}/seats")
	SeatMap seats(@PathVariable UUID id, @RequestParam int fromSeq, @RequestParam int toSeq) {
		return service.seatMap(id, new Segment(fromSeq, toSeq));
	}

	@PostMapping("/api/v1/trips/{id}/holds")
	@ResponseStatus(HttpStatus.CREATED)
	SeatService.Hold hold(@PathVariable UUID id, @Valid @RequestBody HoldRequest req) {
		return service.hold(id, req.seatNo(), new Segment(req.fromSeq(), req.toSeq()));
	}

	@DeleteMapping("/api/v1/holds/{allocationId}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void release(@PathVariable UUID allocationId) {
		service.release(allocationId);
	}
}
