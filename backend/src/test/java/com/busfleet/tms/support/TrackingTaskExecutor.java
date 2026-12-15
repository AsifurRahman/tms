package com.busfleet.tms.support;

import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.core.task.TaskExecutor;

/**
 * Executor for {@code @Async} in tests that counts in-flight tasks across all cached Spring contexts, so
 * {@link DemoFixture} can wait for a previous test's SMS listener before it resets the database. (A synchronous
 * executor would not do: an after-commit listener must run on its own thread to get a real transaction.)
 */
public final class TrackingTaskExecutor implements TaskExecutor {

	private static final AtomicInteger IN_FLIGHT = new AtomicInteger();
	private final ExecutorService delegate = Executors.newCachedThreadPool(r -> {
		Thread t = new Thread(r, "test-async");
		t.setDaemon(true);
		return t;
	});

	@Override
	public void execute(Runnable task) {
		IN_FLIGHT.incrementAndGet();
		try {
			delegate.execute(() -> {
				try {
					task.run();
				}
				finally {
					IN_FLIGHT.decrementAndGet();
				}
			});
		}
		catch (RuntimeException e) {
			IN_FLIGHT.decrementAndGet();
			throw e;
		}
	}

	static void awaitIdle() {
		long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
		while (IN_FLIGHT.get() > 0) {
			if (System.nanoTime() > deadline) {
				throw new IllegalStateException("Async work still running after 10s");
			}
			try {
				Thread.sleep(10);
			}
			catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				throw new IllegalStateException(e);
			}
		}
	}
}
