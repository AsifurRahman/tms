package com.busfleet.tms.support;

import org.springframework.dao.DuplicateKeyException;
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
}
