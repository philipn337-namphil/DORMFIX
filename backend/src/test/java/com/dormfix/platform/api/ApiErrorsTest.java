package com.dormfix.platform.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;

/** The ADR-031 status-to-code table. */
class ApiErrorsTest {
    @Test
    void everyStatusMapsToTheAgreedCode() {
        Map.of(400, "VALIDATION_FAILED", 401, "AUTHENTICATION_REQUIRED", 403, "ACCESS_DENIED",
                404, "RESOURCE_NOT_FOUND", 405, "METHOD_NOT_ALLOWED", 406, "NOT_ACCEPTABLE",
                409, "INVALID_REQUEST_STATE", 413, "PAYLOAD_TOO_LARGE", 415,
                "UNSUPPORTED_MEDIA_TYPE").forEach((status, code) ->
                        assertThat(ApiErrors.codeFor(status)).as("%s", status).isEqualTo(code));
        assertThat(ApiErrors.codeFor(418)).isEqualTo("REQUEST_REJECTED");
        assertThat(ApiErrors.codeFor(503)).isEqualTo("INTERNAL_ERROR");
    }

    @Test
    void aNonErrorStatusIsTreatedAsAnInternalError() {
        assertThat(ApiErrors.normalize(200)).isEqualTo(500);
        assertThat(ApiErrors.normalize(302)).isEqualTo(500);
        assertThat(ApiErrors.normalize(404)).isEqualTo(404);
    }
}
