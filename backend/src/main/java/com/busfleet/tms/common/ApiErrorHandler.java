package com.busfleet.tms.common;

import jakarta.validation.ConstraintViolationException;
import java.sql.SQLException;
import org.springframework.beans.TypeMismatchException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiErrorHandler {

	private static final String EXCLUSION_VIOLATION = "23P01";
	private static final Logger log = LoggerFactory.getLogger(ApiErrorHandler.class);

	@ExceptionHandler(ApiException.class)
	ResponseEntity<ApiError> handleApi(ApiException ex) {
		return response(ex.code(), ex.getMessage());
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex) {
		String message = ex.getBindingResult().getFieldErrors().stream()
				.map(e -> e.getField() + " " + e.getDefaultMessage()).sorted().collect(Collectors.joining("; "));
		return response(ErrorCode.VALIDATION, message.isEmpty() ? "Invalid request" : message);
	}

	@ExceptionHandler(DataIntegrityViolationException.class)
	ResponseEntity<ApiError> handleIntegrity(DataIntegrityViolationException ex) {
		for (Throwable t = ex; t != null; t = t.getCause()) {
			if (t instanceof SQLException sql && EXCLUSION_VIOLATION.equals(sql.getSQLState())) {
				return response(ErrorCode.SEAT_TAKEN, "Seat already taken");
			}
		}
		return internal(ex);
	}

	@ExceptionHandler({ HttpMessageNotReadableException.class, MissingServletRequestParameterException.class })
	ResponseEntity<ApiError> handleMalformed(Exception ex) {
		return response(ErrorCode.VALIDATION, "Malformed request");
	}

	@ExceptionHandler(HttpMediaTypeNotSupportedException.class)
	ResponseEntity<ApiError> handleMediaType(HttpMediaTypeNotSupportedException ex) {
		return ResponseEntity.status(415).body(ApiError.of(ErrorCode.VALIDATION, "Unsupported media type"));
	}

	@ExceptionHandler(HttpRequestMethodNotSupportedException.class)
	ResponseEntity<ApiError> handleMethod(HttpRequestMethodNotSupportedException ex) {
		return ResponseEntity.status(405).body(ApiError.of(ErrorCode.VALIDATION, "Method not supported"));
	}

	@ExceptionHandler(NoResourceFoundException.class)
	ResponseEntity<ApiError> handleNoResource(NoResourceFoundException ex) {
		return response(ErrorCode.NOT_FOUND, "Not found");
	}

	@ExceptionHandler({ TypeMismatchException.class, HandlerMethodValidationException.class,
			ConstraintViolationException.class, ServletRequestBindingException.class })
	ResponseEntity<ApiError> handleBadInput(Exception ex) {
		return response(ErrorCode.VALIDATION, "Invalid request");
	}

	@ExceptionHandler(Exception.class)
	ResponseEntity<ApiError> handleAny(Exception ex) throws Exception {
		if (ex instanceof AccessDeniedException || ex instanceof AuthenticationException) {
			throw ex; // handled by the security entry point / access-denied handler
		}
		if (ex instanceof ErrorResponse er) {
			int status = er.getStatusCode().value();
			if (status >= 500) {
				return internal(ex);
			}
			ErrorCode code = switch (status) {
				case 404 -> ErrorCode.NOT_FOUND;
				case 401 -> ErrorCode.UNAUTHORIZED;
				case 403 -> ErrorCode.FORBIDDEN;
				default -> ErrorCode.VALIDATION;
			};
			return ResponseEntity.status(status).body(ApiError.of(code, "Request failed"));
		}
		return internal(ex);
	}

	private static ResponseEntity<ApiError> internal(Exception ex) {
		log.error("Unhandled exception", ex);
		return response(ErrorCode.INTERNAL, "Internal error");
	}

	private static ResponseEntity<ApiError> response(ErrorCode code, String message) {
		return ResponseEntity.status(code.status()).body(ApiError.of(code, message));
	}
}
