package com.busfleet.tms.identity;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
class AuthController {

	record LoginRequest(@NotBlank String phone, @NotBlank String password) {
	}

	record RefreshRequest(@NotBlank String refreshToken) {
	}

	private final AuthService auth;

	AuthController(AuthService auth) {
		this.auth = auth;
	}

	@PostMapping("/login")
	AuthService.AuthResult login(@Valid @RequestBody LoginRequest request) {
		return auth.login(request.phone(), request.password());
	}

	@PostMapping("/refresh")
	AuthService.AuthResult refresh(@Valid @RequestBody RefreshRequest request) {
		return auth.refresh(request.refreshToken());
	}
}
