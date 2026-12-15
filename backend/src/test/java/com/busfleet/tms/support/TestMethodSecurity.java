package com.busfleet.tms.support;

import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;

/** Enables @PreAuthorize for the test-only endpoints. */
@Configuration(proxyBeanMethods = false)
@EnableMethodSecurity
class TestMethodSecurity {
}
