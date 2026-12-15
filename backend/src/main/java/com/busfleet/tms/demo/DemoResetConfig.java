package com.busfleet.tms.demo;

import javax.sql.DataSource;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;

/** Wires {@link DemoSeeder} on the profile's primary datasource, which application-reset-demo.yml sets to tms_owner. */
@Configuration(proxyBeanMethods = false)
@Profile("reset-demo")
class DemoResetConfig {

	@Bean
	DemoSeeder demoSeeder(DataSource ownerDataSource) {
		return new DemoSeeder(JdbcClient.create(ownerDataSource),
				PasswordEncoderFactories.createDelegatingPasswordEncoder());
	}
}
