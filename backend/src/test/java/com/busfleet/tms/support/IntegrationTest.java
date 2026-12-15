package com.busfleet.tms.support;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/**
 * Full-context test against the shared Testcontainers PostgreSQL (app user tms_app, Flyway user tms_owner)
 * with a {@link MutableClock}. Use {@link TestDatabase#ownerJdbc()} for fixtures that bypass RLS.
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Documented
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestInfrastructure.class)
public @interface IntegrationTest {
}
