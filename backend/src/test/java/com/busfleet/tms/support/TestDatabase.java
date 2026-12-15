package com.busfleet.tms.support;

import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.MountableFile;

/** One PostgreSQL 16 container per JVM, initialised by the same roles script that docker-compose uses. */
public final class TestDatabase {

	public static final String APP_USER = "tms_app";
	public static final String APP_PASSWORD = "app_dev";
	public static final String OWNER_USER = "tms_owner";
	public static final String OWNER_PASSWORD = "owner_dev";
	private static final String DATABASE = "tms";

	private static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:16")
			.withCopyFileToContainer(MountableFile.forHostPath("docker/postgres-init/01-roles.sql"),
					"/docker-entrypoint-initdb.d/01-roles.sql");

	private static DataSource ownerDataSource;
	private static JdbcClient ownerJdbc;

	private TestDatabase() {
	}

	public static synchronized String appUrl() {
		start();
		return url();
	}


	/** Test-only DataSource connected as tms_owner (not subject to RLS). Not a Spring bean. */
	public static synchronized DataSource ownerDataSource() {
		start();
		if (ownerDataSource == null) {
			ownerDataSource = pooledOwner();
		}
		return ownerDataSource;
	}

	/** A single shared JdbcClient on {@link #ownerDataSource()}. */
	public static synchronized JdbcClient ownerJdbc() {
		if (ownerJdbc == null) {
			ownerJdbc = JdbcClient.create(ownerDataSource());
		}
		return ownerJdbc;
	}

	/** Small pool, built once: a fresh TCP+SCRAM connection per statement exhausts ephemeral ports on Windows. */
	private static DataSource pooledOwner() {
		HikariConfig config = new HikariConfig();
		config.setJdbcUrl(url());
		config.setUsername(OWNER_USER);
		config.setPassword(OWNER_PASSWORD);
		config.setMaximumPoolSize(2);
		config.setPoolName("test-owner");
		return new HikariDataSource(config);
	}

	private static void start() {
		if (!POSTGRES.isRunning()) {
			POSTGRES.start();
		}
	}

	private static String url() {
		return "jdbc:postgresql://" + POSTGRES.getHost() + ":" + POSTGRES.getMappedPort(5432) + "/" + DATABASE;
	}
}
