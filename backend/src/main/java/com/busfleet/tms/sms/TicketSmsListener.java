package com.busfleet.tms.sms;

import com.busfleet.tms.booking.Ticket;
import com.busfleet.tms.booking.TicketRepository;
import com.busfleet.tms.booking.events.TicketSold;
import com.busfleet.tms.masterdata.MasterDataRepository;
import com.busfleet.tms.masterdata.RouteStop;
import com.busfleet.tms.masterdata.Trip;
import com.busfleet.tms.tenant.TenantContext;
import com.busfleet.tms.tenant.TenantRepository;
import java.time.Clock;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sends the ticket SMS after the sale has committed, off the request thread. A gateway or logging failure is
 * recorded (or logged) and never reaches the sale.
 */
@Component
public class TicketSmsListener {

	private static final Logger log = LoggerFactory.getLogger(TicketSmsListener.class);
	private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("d MMM h:mm a", Locale.ENGLISH)
			.withZone(ZoneId.of("Asia/Dhaka"));

	private final SmsGateway gateway;
	private final SmsLogRepository smsLog;
	private final TicketRepository tickets;
	private final MasterDataRepository masterData;
	private final TenantRepository tenants;
	private final TransactionTemplate tx;
	private final Clock clock;

	public TicketSmsListener(SmsGateway gateway, SmsLogRepository smsLog, TicketRepository tickets,
			MasterDataRepository masterData, TenantRepository tenants, TransactionTemplate tx, Clock clock) {
		this.gateway = gateway;
		this.smsLog = smsLog;
		this.tickets = tickets;
		this.masterData = masterData;
		this.tenants = tenants;
		this.tx = tx;
		this.clock = clock;
	}

	@Async
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void onTicketSold(TicketSold event) {
		try {
			TenantContext.callAs(event.tenantId(), () -> {
				send(event);
				return null;
			});
		}
		catch (RuntimeException e) {
			log.error("Ticket SMS for {} failed", event.ticketId(), e);
		}
	}

	private void send(TicketSold event) {
		Ticket ticket = tx.execute(s -> tickets.find(event.ticketId()).orElseThrow());
		String body = tx.execute(s -> body(ticket, event));
		boolean sent = false;
		long cost = 0;
		try {
			SmsGateway.SmsResult result = gateway.send(ticket.passengerPhone(), body);
			sent = result.ok();
			cost = result.costPoisha();
		}
		catch (RuntimeException e) {
			log.warn("SMS gateway failed for ticket {}", ticket.ticketNo(), e);
		}
		boolean ok = sent;
		long costPoisha = cost;
		tx.executeWithoutResult(s -> smsLog.insert(ticket.id(), ticket.passengerPhone(), body, gateway.provider(),
				ok, costPoisha, clock.instant()));
	}

	private String body(Ticket ticket, TicketSold event) {
		Trip trip = masterData.trip(ticket.tripId()).orElseThrow();
		List<RouteStop> stops = masterData.stops(trip.routeId());
		String from = bn(stops, ticket.fromSeq());
		String to = bn(stops, ticket.toSeq());
		String when = WHEN.format(ticket.boardingDepartsAt()).replace('\u202f', ' ');
		return "টিকিট " + ticket.ticketNo() + ": " + from + " থেকে " + to + ", আসন " + ticket.seatNo() + ", "
				+ when + ", ভাড়া ৳" + ticket.farePoisha() / 100 + "। " + tenants.current().name();
	}

	private static String bn(List<RouteStop> stops, int seq) {
		return stops.stream().filter(s -> s.seq() == seq).findFirst().orElseThrow().stopNameBn();
	}
}
