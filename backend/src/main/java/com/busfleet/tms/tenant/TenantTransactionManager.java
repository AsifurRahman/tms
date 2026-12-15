package com.busfleet.tms.tenant;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.TransactionDefinition;

/** Sets the transaction-local {@code app.tenant_id} on every new transaction so row-level security applies. */
public class TenantTransactionManager extends JdbcTransactionManager {

	public TenantTransactionManager(DataSource dataSource) {
		super(dataSource);
	}

	@Override
	protected void prepareTransactionalConnection(Connection con, TransactionDefinition definition)
			throws SQLException {
		super.prepareTransactionalConnection(con, definition);
		try (PreparedStatement ps = con.prepareStatement("select set_config('app.tenant_id', ?, true)")) {
			ps.setString(1, TenantContext.current().map(Object::toString).orElse(""));
			ps.execute();
		}
	}
}
