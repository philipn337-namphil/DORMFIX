package com.dormfix.identity.api;

import com.dormfix.platform.api.ApiErrors;
import org.springframework.dao.DataIntegrityViolationException;
import com.dormfix.identity.application.CurrentUserNotFoundException;
import com.dormfix.platform.api.ApiError;
import com.dormfix.platform.api.RequestTraceFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice(assignableTypes = MeController.class)
public class MeExceptionHandler {
    @ExceptionHandler({CurrentUserNotFoundException.class, IllegalArgumentException.class})
    ResponseEntity<ApiError> invalidAuthentication(HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(new ApiError(Instant.now(), 401,
                "AUTHENTICATION_REQUIRED", "Authentication is required.", request.getRequestURI(),
                (String) request.getAttribute(RequestTraceFilter.TRACE_ATTRIBUTE), List.of()));
    }

    /** Required by the review rule: an integrity failure keeps the standard error body. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> dataIntegrity(HttpServletRequest request) {
        return ResponseEntity.status(409).body(ApiErrors.body(409, request.getRequestURI(),
                (String) request.getAttribute(RequestTraceFilter.TRACE_ATTRIBUTE)));
    }

    /** ADR-031 shared fallback: protocol errors keep their status, anything else is a 500. */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception error, HttpServletRequest request) {
        return ApiErrors.fallback(request, error);
    }
}
