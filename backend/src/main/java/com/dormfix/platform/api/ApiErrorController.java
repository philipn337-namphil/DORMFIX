package com.dormfix.platform.api;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.boot.web.servlet.error.ErrorController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Replaces Spring Boot's default /error body (ADR-031). The container re-dispatches here when an
 * error escaped every controller advice; the answer keeps the original status, path and trace id
 * in the standard error body. Security permits only the ERROR dispatch, so a client calling
 * /error directly is still denied.
 */
@RestController
public class ApiErrorController implements ErrorController {
    private final ApiErrorWriter errors;

    public ApiErrorController(ApiErrorWriter errors) {
        this.errors = errors;
    }

    @RequestMapping("/error")
    public void error(HttpServletRequest request, HttpServletResponse response)
            throws IOException {
        Object status = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
        int value = ApiErrors.normalize(status instanceof Integer code ? code : 500);
        Object uri = request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI);
        String path = uri instanceof String original ? original : request.getRequestURI();
        errors.write(request, response, value, ApiErrors.codeFor(value),
                ApiErrors.messageFor(value), path);
    }
}
