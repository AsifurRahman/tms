package com.busfleet.tms.cash;

import com.busfleet.tms.audit.AuditAction;
import com.busfleet.tms.audit.AuditService;
import com.busfleet.tms.cash.events.CashClosed;
import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.identity.CurrentUser;
import com.busfleet.tms.identity.Role;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Shift-based cash closing. A counter's periods are half-open, {@code (period_start, period_end]}, and tile the
 * timeline from the epoch, so every sale and refund falls in exactly one period.
 */
@Service
public class CashService {

	private static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private final CashRepository repo;
	private final CounterLocks locks;
	private final AuditService audit;
	private final ApplicationEventPublisher events;
	private final Clock clock;

	public CashService(CashRepository repo, CounterLocks locks, AuditService audit, ApplicationEventPublisher events,
			Clock clock) {
		this.repo = repo;
		this.locks = locks;
		this.audit = audit;
		this.events = events;
		this.clock = clock;
	}

	/**
	 * Open period of a counter. A counterman always sees his own counter; managers and owners name one.
	 */
	@Transactional(readOnly = true)
	public CashPosition position(UUID requestedCounterId) {
		CurrentUser user = CurrentUser.get();
		UUID counterId;
		if (user.role() == Role.COUNTERMAN) {
			counterId = requireOwnCounter(user);
		}
		else if (user.role() == Role.MANAGER || user.role() == Role.OWNER) {
			if (requestedCounterId == null) {
				throw new ApiException(ErrorCode.VALIDATION, "counterId is required");
			}
			counterId = requestedCounterId;
		}
		else {
			throw new ApiException(ErrorCode.FORBIDDEN, "Not allowed to view cash positions");
		}
		String name = repo.counterName(counterId)
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Counter not found"));
		Instant start = repo.lastPeriodEnd(counterId);
		CashRepository.Totals t = repo.totals(counterId, start, clock.instant());
		return new CashPosition(counterId, name, start, t.salesPoisha(), t.refundsPoisha(), t.expectedPoisha(),
				t.ticketCount(), t.refundCount());
	}

	@Transactional
	public CashClosing close(long actualPoisha) {
		CurrentUser user = CurrentUser.get();
		if (user.role() != Role.COUNTERMAN) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Only counter staff can close their shift");
		}
		UUID counterId = requireOwnCounter(user);
		requireNonNegative(actualPoisha);
		// Lock first, then read the clock: sales still in flight commit before period_end is chosen.
		locks.lockExclusive(counterId);
		Instant start = repo.lastPeriodEnd(counterId);
		// Never close before the previous period ended, even if the clock stepped backwards.
		Instant now = clock.instant();
		if (start != null && now.isBefore(start)) {
			now = start;
		}
		long expected = repo.totals(counterId, start, now).expectedPoisha();
		CashClosing closing = new CashClosing(UUID.randomUUID(), counterId, start, now, expected, actualPoisha,
				actualPoisha - expected, null);
		repo.insertClosing(closing, user.userId(), now);
		audit.record(AuditAction.CASH_CLOSED, "cash_closing", closing.id(), null, auditDetail(closing));
		events.publishEvent(new CashClosed(user.tenantId(), counterId, closing.id(), expected, actualPoisha,
				closing.differencePoisha(), now));
		return closing;
	}

	@Transactional
	public CashClosing correct(UUID closingId, long actualPoisha) {
		CurrentUser user = CurrentUser.get();
		if (user.role() != Role.MANAGER) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Only a manager can correct a closing");
		}
		requireNonNegative(actualPoisha);
		CashClosing original = repo.find(closingId)
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Closing not found"));
		locks.lockExclusive(original.counterId());
		if (repo.isSuperseded(closingId)) {
			throw alreadyCorrected();
		}
		long expected = repo.totals(original.counterId(), original.periodStart(), original.periodEnd())
				.expectedPoisha();
		CashClosing correction = new CashClosing(UUID.randomUUID(), original.counterId(), original.periodStart(),
				original.periodEnd(), expected, actualPoisha, actualPoisha - expected, closingId);
		try {
			repo.insertClosing(correction, user.userId(), clock.instant());
		}
		catch (DuplicateKeyException e) {
			throw alreadyCorrected();
		}
		audit.record(AuditAction.CASH_CLOSING_CORRECTED, "cash_closing", correction.id(), auditDetail(original),
				auditDetail(correction));
		return correction;
	}

	/** Every row, originals and corrections, whose period ended on the given Dhaka date. */
	@Transactional(readOnly = true)
	public List<CashClosing> closingsOn(LocalDate date) {
		CurrentUser user = CurrentUser.get();
		UUID counterId = null;
		if (user.role() == Role.COUNTERMAN) {
			counterId = requireOwnCounter(user);
		}
		else if (user.role() != Role.MANAGER && user.role() != Role.OWNER) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Not allowed to view cash closings");
		}
		return repo.closingsEnding(date.atStartOfDay(DHAKA).toInstant(), date.plusDays(1).atStartOfDay(DHAKA).toInstant(),
				counterId);
	}

	private static UUID requireOwnCounter(CurrentUser user) {
		if (user.counterId() == null) {
			throw new ApiException(ErrorCode.FORBIDDEN, "No counter is assigned to this user");
		}
		return user.counterId();
	}

	private static void requireNonNegative(long actualPoisha) {
		if (actualPoisha < 0) {
			throw new ApiException(ErrorCode.VALIDATION, "actualPoisha must not be negative");
		}
	}

	private static ApiException alreadyCorrected() {
		return new ApiException(ErrorCode.ALREADY_CORRECTED, "This closing has already been corrected");
	}

	private static Map<String, Object> auditDetail(CashClosing c) {
		return Map.of("counterId", c.counterId(), "periodStart", c.periodStart().toString(), "periodEnd",
				c.periodEnd().toString(), "expectedPoisha", c.expectedPoisha(), "actualPoisha", c.actualPoisha(),
				"differencePoisha", c.differencePoisha());
	}
}
