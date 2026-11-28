package com.dormfix.platform.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.servlet.ServletException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

/** Phase 0 review item 6: a request whose exception escapes the chain must not be logged as 200. */
class RequestTraceFilterTest {
    private final Logger logger = (Logger) LoggerFactory.getLogger(RequestTraceFilter.class);
    private final ListAppender<ILoggingEvent> appender = new ListAppender<>();

    @BeforeEach
    void attach() {
        appender.start();
        logger.addAppender(appender);
    }

    @AfterEach
    void detach() {
        logger.detachAppender(appender);
    }

    @Test
    void anEscapingExceptionIsLoggedAs500AndStillPropagates() {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/me");
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertThatThrownBy(() -> new RequestTraceFilter().doFilter(request, response,
                (req, res) -> {
                    throw new ServletException("boom");
                })).isInstanceOf(ServletException.class);

        assertThat(loggedStatus()).isEqualTo(500);
    }

    @Test
    void aNormalResponseKeepsItsOwnStatus() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/me");
        MockHttpServletResponse response = new MockHttpServletResponse();

        new RequestTraceFilter().doFilter(request, response,
                (req, res) -> ((MockHttpServletResponse) res).setStatus(404));

        assertThat(loggedStatus()).isEqualTo(404);
    }

    private Object loggedStatus() {
        assertThat(appender.list).hasSize(1);
        return appender.list.get(0).getKeyValuePairs().stream()
                .filter(pair -> pair.key.equals("httpStatus")).map(pair -> pair.value)
                .findFirst().orElseThrow();
    }
}
