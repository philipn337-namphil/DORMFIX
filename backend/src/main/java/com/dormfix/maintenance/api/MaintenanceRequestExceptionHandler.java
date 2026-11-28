package com.dormfix.maintenance.api;

import com.dormfix.platform.api.ApiErrors;
import com.dormfix.catalog.application.MaintenanceCategoryNotFoundException;
import com.dormfix.identity.application.UserNotFoundException;
import com.dormfix.location.application.BuildingNotFoundException;
import com.dormfix.location.application.DormitoryNotFoundException;
import com.dormfix.location.application.FacilityNotFoundException;
import com.dormfix.location.application.SpaceNotFoundException;
import com.dormfix.maintenance.application.AttachmentNotFoundException;
import com.dormfix.maintenance.application.AttachmentStorageUnavailableException;
import com.dormfix.maintenance.application.CommentNotFoundException;
import com.dormfix.maintenance.application.FileTooLargeException;
import com.dormfix.maintenance.application.InvalidFileTypeException;
import com.dormfix.maintenance.application.InvalidEntryPolicyException;
import com.dormfix.maintenance.application.InvalidMaintenanceQueryException;
import com.dormfix.maintenance.application.InvalidPreferredVisitTimeException;
import com.dormfix.maintenance.application.InvalidVisitTimeException;
import com.dormfix.maintenance.application.InvalidWorkerException;
import com.dormfix.maintenance.application.MaintenanceRequestConflictException;
import com.dormfix.maintenance.application.MaintenanceRequestNotFoundException;
import com.dormfix.maintenance.application.RequestAlreadyAssignedException;
import com.dormfix.maintenance.application.RequestVersionConflictException;
import com.dormfix.maintenance.application.VisitNotFoundException;
import com.dormfix.maintenance.application.WorkerNotAssignedException;
import com.dormfix.maintenance.application.WorkerNotFoundException;
import com.dormfix.platform.api.ApiError;
import com.dormfix.platform.api.RequestTraceFilter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestControllerAdvice(assignableTypes = MaintenanceRequestController.class)
public class MaintenanceRequestExceptionHandler {
    @ExceptionHandler({SpaceNotFoundException.class, BuildingNotFoundException.class,
            DormitoryNotFoundException.class, FacilityNotFoundException.class,
            MaintenanceCategoryNotFoundException.class, UserNotFoundException.class,
            MaintenanceRequestNotFoundException.class, WorkerNotFoundException.class,
            VisitNotFoundException.class, CommentNotFoundException.class,
            AttachmentNotFoundException.class})
    ResponseEntity<ApiError> notFound(RuntimeException error, HttpServletRequest request) {
        return response(request, HttpStatus.NOT_FOUND, code(error), "Resource was not found.", List.of());
    }

    /**
     * A WORKER who is not the current active assignee, including a former assignee. Distinct from
     * ACCESS_DENIED, which is for a role that cannot use the command at all.
     */
    @ExceptionHandler(WorkerNotAssignedException.class)
    ResponseEntity<ApiError> workerNotAssigned(HttpServletRequest request) {
        return response(request, HttpStatus.FORBIDDEN, "WORKER_NOT_ASSIGNED",
                "The caller is not the current assignee.", List.of());
    }

    @ExceptionHandler(RequestAlreadyAssignedException.class)
    ResponseEntity<ApiError> alreadyAssigned(HttpServletRequest request) {
        return response(request, HttpStatus.CONFLICT, "REQUEST_ALREADY_ASSIGNED",
                "The request already has this active assignment.", List.of());
    }

    @ExceptionHandler(InvalidWorkerException.class)
    ResponseEntity<ApiError> invalidWorker(HttpServletRequest request) {
        return response(request, HttpStatus.CONFLICT, "INVALID_WORKER",
                "The worker cannot be assigned.", List.of());
    }

    @ExceptionHandler(RequestVersionConflictException.class)
    ResponseEntity<ApiError> versionConflict(HttpServletRequest request) {
        return response(request, HttpStatus.CONFLICT, "VERSION_CONFLICT",
                "The request has changed. Reload and try again.", List.of());
    }

    @ExceptionHandler(InvalidMaintenanceQueryException.class)
    ResponseEntity<ApiError> invalidQuery(InvalidMaintenanceQueryException error,
            HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", error.getMessage(),
                List.of());
    }

    /**
     * Type mismatches on query and path parameters, for example a non-numeric page value, so they
     * answer the standard 400 contract rather than a container default body.
     */
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiError> typeMismatch(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                "The request contains invalid fields.", List.of());
    }

    /**
     * Required by the standard error contract: without these, a rollback or an unmapped failure
     * would return a container default body with no code, traceId or fieldErrors.
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> dataIntegrity(HttpServletRequest request) {
        return response(request, HttpStatus.CONFLICT, "INVALID_REQUEST_STATE",
                "The request conflicts with the current data state.", List.of());
    }

    /** ADR-031 shared fallback: protocol errors keep their status, anything else is a 500. */
    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> unexpected(Exception error, HttpServletRequest request) {
        return ApiErrors.fallback(request, error);
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ApiError> forbidden(HttpServletRequest request) {
        return response(request, HttpStatus.FORBIDDEN, "ACCESS_DENIED", "Access is denied.", List.of());
    }

    @ExceptionHandler(MaintenanceRequestConflictException.class)
    ResponseEntity<ApiError> conflict(MaintenanceRequestConflictException error,
            HttpServletRequest request) {
        return response(request, HttpStatus.CONFLICT, "INVALID_REQUEST_STATE", error.getMessage(),
                List.of());
    }

    @ExceptionHandler(InvalidEntryPolicyException.class)
    ResponseEntity<ApiError> invalidEntryPolicy(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "INVALID_ENTRY_POLICY", "Invalid entry policy.",
                List.of());
    }

    @ExceptionHandler(InvalidFileTypeException.class)
    ResponseEntity<ApiError> invalidFileType(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "INVALID_FILE_TYPE",
                "The file type is not allowed.", List.of());
    }

    @ExceptionHandler(FileTooLargeException.class)
    ResponseEntity<ApiError> fileTooLarge(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "FILE_TOO_LARGE",
                "The file size is not allowed.", List.of());
    }

    /**
     * Object storage is not connected. This keeps the standard error body; it is not one of the
     * frozen 4xx meanings because the request itself was acceptable.
     */
    @ExceptionHandler(AttachmentStorageUnavailableException.class)
    ResponseEntity<ApiError> storageUnavailable(HttpServletRequest request) {
        return response(request, HttpStatus.SERVICE_UNAVAILABLE, "STORAGE_UNAVAILABLE",
                "Attachment storage is not available.", List.of());
    }

    @ExceptionHandler(InvalidVisitTimeException.class)
    ResponseEntity<ApiError> invalidVisitTime(InvalidVisitTimeException error,
            HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "INVALID_VISIT_TIME", error.getMessage(),
                List.of());
    }

    @ExceptionHandler(InvalidPreferredVisitTimeException.class)
    ResponseEntity<ApiError> invalidPreferredVisitTime(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "INVALID_VISIT_TIME",
                "Invalid preferred visit time.", List.of());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> validationFailed(MethodArgumentNotValidException error,
            HttpServletRequest request) {
        List<ApiError.FieldError> fields = error.getBindingResult().getFieldErrors().stream()
                .map(field -> new ApiError.FieldError(field.getField(), field.getDefaultMessage()))
                .sorted(Comparator.comparing(ApiError.FieldError::field))
                .toList();
        return response(request, HttpStatus.BAD_REQUEST, "VALIDATION_FAILED",
                "The request contains invalid fields.", fields);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ApiError> unreadableRequest(HttpServletRequest request) {
        return response(request, HttpStatus.BAD_REQUEST, "INVALID_REQUEST",
                "The request body is invalid.", List.of());
    }

    private String code(RuntimeException error) {
        if (error instanceof SpaceNotFoundException) {
            return "SPACE_NOT_FOUND";
        }
        if (error instanceof BuildingNotFoundException) {
            return "BUILDING_NOT_FOUND";
        }
        if (error instanceof DormitoryNotFoundException) {
            return "DORMITORY_NOT_FOUND";
        }
        if (error instanceof FacilityNotFoundException) {
            return "FACILITY_NOT_FOUND";
        }
        if (error instanceof MaintenanceCategoryNotFoundException) {
            return "CATEGORY_NOT_FOUND";
        }
        if (error instanceof UserNotFoundException) {
            return "USER_NOT_FOUND";
        }
        if (error instanceof MaintenanceRequestNotFoundException) {
            return "REQUEST_NOT_FOUND";
        }
        if (error instanceof WorkerNotFoundException) {
            return "WORKER_NOT_FOUND";
        }
        if (error instanceof VisitNotFoundException) {
            return "VISIT_NOT_FOUND";
        }
        if (error instanceof CommentNotFoundException) {
            return "COMMENT_NOT_FOUND";
        }
        if (error instanceof AttachmentNotFoundException) {
            return "ATTACHMENT_NOT_FOUND";
        }
        // No guessed default: an unmapped type must not silently answer with another frozen code.
        throw new IllegalStateException("Unmapped not-found exception: " + error.getClass());
    }

    private ResponseEntity<ApiError> response(HttpServletRequest request, HttpStatus status,
            String code, String message, List<ApiError.FieldError> fields) {
        return ResponseEntity.status(status).body(new ApiError(Instant.now(), status.value(), code,
                message, request.getRequestURI(),
                (String) request.getAttribute(RequestTraceFilter.TRACE_ATTRIBUTE), fields));
    }
}
