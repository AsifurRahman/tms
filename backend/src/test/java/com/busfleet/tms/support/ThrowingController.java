package com.busfleet.tms.support;

import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Test-only endpoints that fail on purpose, to prove error mapping. */
@RestController
class ThrowingController {

	@GetMapping("/api/v1/test/boom")
	String boom() {
		throw new IllegalStateException("secret internal detail");
	}

	@GetMapping("/api/v1/test/unique")
	String unique() {
		throw new DuplicateKeyException("duplicate key value violates unique constraint secret");
	}

	@GetMapping("/api/v1/test/item/{id}")
	String item(@PathVariable UUID id) {
		return id.toString();
	}

	@GetMapping("/api/v1/test/status")
	String status() {
		throw new ResponseStatusException(HttpStatus.NOT_FOUND);
	}

	@GetMapping("/api/v1/test/managers-only")
	@PreAuthorize("hasRole('MANAGER')")
	String managersOnly() {
		return "ok";
	}
}
