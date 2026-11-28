package com.dormfix.platform.api;

import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponse;

/**
 * ADR-031: the one status-to-code table for errors a feature advice did not handle more
 * specifically, and the shared fallback every feature advice calls. Messages are fixed per status;
 * an exception message, class name or stack trace never reaches a response body.
 */
public final class ApiErrors {
    private static final Logger LOG = LoggerFactory.getLogger(ApiErrors.class);

    private ApiErrors() { }

    public static String codeFor(int status) {
        return switch (status) {
            case 400 -> "VALIDATION_FAILED";
            case 401 -> "AUTHENTICATION_REQUIRED";
            case 403 -> "ACCESS_DENIED";
            case 404 -> "RESOURCE_NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 406 -> "NOT_ACCEPTABLE";
            case 409 -> "INVALID_REQUEST_STATE";
            case 413 -> "PAYLOAD_TOO_LARGE";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            default -> status >= 500 ? "INTERNAL_ERROR" : "REQUEST_REJECTED";
        };
    }

    public static String messageFor(int status) {
        return switch (status) {
            case 400 -> "The request contains invalid fields.";
            case 401 -> "Authentication is required.";
            case 403 -> "Access is denied.";
            case 404 -> "Resource was not found.";
            case 405 -> "The HTTP method is not supported for this path.";
            case 406 -> "The requested response type is not supported.";
            case 409 -> "The request conflicts with the current data state.";
            case 413 -> "The request is too large.";
            case 415 -> "The request content type is not supported.";
            default -> status >= 500 ? "The request could not be completed."
                    : "The request was rejected.";
        };
    }

    /** A status not in 400..599 is a defect upstream and is answered as 500. */
    public static int normalize(int status) {
        return status >= 400 && status <= 599 ? status : 500;
    }

    public static ApiError body(int status, String path, String traceId) {
        return new ApiError(Instant.now(), status, codeFor(status), messageFor(status), path,
                traceId, List.of());
    }

    /**
     * The shared {@code Exception} fallback. A Spring protocol error (unsupported media type, method
     * not allowed and so on) keeps its own status; anything else is an unexpected failure and is
     * logged server-side with the trace id before answering 500.
     */
    public static ResponseEntity<ApiError> fallback(HttpServletRequest request, Exception error) {
        int status;
        if (error instanceof ErrorResponse protocol) {
            status = normalize(protocol.getStatusCode().value());
        } else {
            status = 500;
            LOG.error("Unexpected request failure", error);
        }
        return ResponseEntity.status(status).body(body(status, request.getRequestURI(),
                (String) request.getAttribute(RequestTraceFilter.TRACE_ATTRIBUTE)));
    }
}
