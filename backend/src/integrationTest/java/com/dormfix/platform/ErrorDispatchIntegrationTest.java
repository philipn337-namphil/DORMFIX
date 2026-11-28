package com.dormfix.platform;

import static org.assertj.core.api.Assertions.assertThat;

import com.dormfix.identity.application.CurrentUserService;
import com.dormfix.identity.application.SignupService;
import com.dormfix.location.application.DormitoryQueryService;
import com.dormfix.test.TestJwtKeys;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Phase 0 review item 1: errors that leave a controller advice are re-dispatched to /error by the
 * container. That dispatch must keep the original status and the standard error body; it must not
 * be turned into 401 or 403 by the deny-all default.
 */
@Testcontainers
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ErrorDispatchIntegrationTest {
    private static final ObjectMapper JSON = new ObjectMapper();

    @Container
    static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>("postgres:17.6-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", DB::getJdbcUrl);
        registry.add("spring.datasource.username", DB::getUsername);
        registry.add("spring.datasource.password", DB::getPassword);
        TestJwtKeys.register(registry);
    }

    @Autowired
    TestRestTemplate http;
    @Autowired
    JdbcTemplate jdbc;
    @MockitoSpyBean
    SignupService signupService;
    @MockitoSpyBean
    CurrentUserService currentUserService;
    @MockitoSpyBean
    DormitoryQueryService dormitoryQueryService;

    @Test
    void anUnexpectedFailureOnAnAnonymousPathIsA500NotA401() throws Exception {
        doThrow(new IllegalStateException("boom")).when(signupService).signup(any());

        ResponseEntity<String> response = http.exchange("/api/v1/auth/signup", HttpMethod.POST,
                new HttpEntity<>("{\"name\":\"A\",\"email\":\"" + key() + "@test\","
                        + "\"password\":\"pw-123456\"}", json()), String.class);

        assertStandardError(response, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");
        assertThat(response.getBody()).doesNotContain("boom").doesNotContain("IllegalState");
    }

    @Test
    void anUnexpectedFailureOnAnAuthenticatedPathIsA500NotA403() throws Exception {
        doThrow(new IllegalStateException("boom")).when(currentUserService).findById(any());

        ResponseEntity<String> me = http.exchange("/api/v1/me", HttpMethod.GET,
                new HttpEntity<>(headers(user("RESIDENT"), "RESIDENT")), String.class);
        assertStandardError(me, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");

        doThrow(new IllegalStateException("boom")).when(dormitoryQueryService)
                .findActiveDormitories();
        ResponseEntity<String> dormitories = http.exchange("/api/v1/dormitories", HttpMethod.GET,
                new HttpEntity<>(headers(user("RESIDENT"), "RESIDENT")), String.class);
        assertStandardError(dormitories, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR");
    }

    @Test
    void aWrongContentTypeKeepsItsStatusInsteadOfBecomingA401() throws Exception {
        HttpHeaders text = new HttpHeaders();
        text.setContentType(MediaType.TEXT_PLAIN);

        ResponseEntity<String> response = http.exchange("/api/v1/auth/login", HttpMethod.POST,
                new HttpEntity<>("hello", text), String.class);

        assertStandardError(response, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
    }

    @Test
    void anUnsupportedMethodOnAnAuthenticatedPathKeepsItsStatusInsteadOfBecomingA403()
            throws Exception {
        ResponseEntity<String> response = http.exchange("/api/v1/admin/users", HttpMethod.DELETE,
                new HttpEntity<>(headers(user("SUPER_ADMIN"), "SUPER_ADMIN")), String.class);

        assertStandardError(response, HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED");
    }

    @Test
    void aFeatureFallbackDoesNotTurnAProtocolErrorIntoA500() throws Exception {
        HttpHeaders text = headers(user("RESIDENT"), "RESIDENT");
        text.setContentType(MediaType.TEXT_PLAIN);

        ResponseEntity<String> response = http.exchange("/api/v1/maintenance-requests",
                HttpMethod.POST, new HttpEntity<>("hello", text), String.class);

        assertStandardError(response, HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE");
    }

    @Test
    void theOriginalPathIsReportedNotTheErrorPath() throws Exception {
        doThrow(new IllegalStateException("boom")).when(currentUserService).findById(any());

        ResponseEntity<String> me = http.exchange("/api/v1/me", HttpMethod.GET,
                new HttpEntity<>(headers(user("RESIDENT"), "RESIDENT")), String.class);

        assertThat(JSON.readTree(me.getBody()).get("path").asText()).isEqualTo("/api/v1/me");
    }

    @Test
    void theErrorPathIsNotAPublicBackDoor() {
        // A direct request to /error is a REQUEST dispatch, not an ERROR dispatch: still denied.
        assertThat(http.getForEntity("/error", String.class).getStatusCode())
                .isIn(HttpStatus.UNAUTHORIZED, HttpStatus.FORBIDDEN);
    }

    private void assertStandardError(ResponseEntity<String> response, HttpStatus status,
            String code) throws Exception {
        assertThat(response.getStatusCode()).as(response.getBody()).isEqualTo(status);
        JsonNode body = JSON.readTree(response.getBody());
        assertThat(body.get("code").asText()).isEqualTo(code);
        assertThat(body.get("status").asInt()).isEqualTo(status.value());
        assertThat(body.get("traceId").asText()).isNotBlank();
        assertThat(body.get("fieldErrors").isArray()).isTrue();
        assertThat(body.has("trace")).isFalse();
        assertThat(body.has("exception")).isFalse();
    }

    private HttpHeaders json() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private long user(String role) {
        String name = key();
        long id = jdbc.queryForObject(
                "insert into app_user(email,password_hash,name,status,created_at,updated_at)"
                        + " values (?,'h',?,'ACTIVE',current_timestamp,current_timestamp) returning id",
                Long.class, name + "@test", name);
        jdbc.update("insert into user_roles(user_id,role) values (?,?)", id, role);
        return id;
    }

    private String key() {
        return UUID.randomUUID().toString().substring(0, 20);
    }

    private HttpHeaders headers(long id, String... roles) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setBearerAuth(token(id, List.of(roles)));
        return headers;
    }

    private String token(long id, List<String> roles) {
        Instant now = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder().issuer(TestJwtKeys.ISSUER)
                .audience(List.of(TestJwtKeys.AUDIENCE)).subject(Long.toString(id))
                .issuedAt(now.minusSeconds(1)).notBefore(now.minusSeconds(1))
                .expiresAt(now.plusSeconds(300)).claim("roles", roles).build();
        RSAKey key = new RSAKey.Builder(TestJwtKeys.publicKey())
                .privateKey(TestJwtKeys.privateKey()).keyID(TestJwtKeys.KEY_ID)
                .algorithm(JWSAlgorithm.RS256).build();
        JwtEncoder encoder = new NimbusJwtEncoder(new ImmutableJWKSet<>(new JWKSet(key)));
        return encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(SignatureAlgorithm.RS256).keyId(TestJwtKeys.KEY_ID).build(), claims))
                .getTokenValue();
    }

}
