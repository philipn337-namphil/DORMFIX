FROM eclipse-temurin:21-jdk-jammy AS build
WORKDIR /workspace
COPY gradlew gradlew.bat settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x gradlew
COPY config ./config
COPY src ./src
RUN ./gradlew --no-daemon check bootJar

# ADR-032: migration-only image built from the same commit as the app. Flyway CLI matches the
# app's flyway-core version; only the migration scripts are copied, no app code or secrets.
# Build with --target migrations. The default target below stays the app runtime.
FROM flyway/flyway:11.7.2-alpine@sha256:a493a5ef0700f6d1ef4f7b83320f79601071b20749c2eca1d73dd2e352948656 AS migrations
COPY src/main/resources/db/migration /flyway/sql
ENV FLYWAY_LOCATIONS=filesystem:/flyway/sql \
    FLYWAY_CLEAN_DISABLED=true \
    FLYWAY_BASELINE_ON_MIGRATE=false \
    FLYWAY_VALIDATE_ON_MIGRATE=true \
    FLYWAY_IGNORE_MIGRATION_PATTERNS=*:pending \
    REDGATE_DISABLE_TELEMETRY=true

FROM eclipse-temurin:21-jre-jammy AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 10001 dormfix \
    && useradd --system --uid 10001 --gid dormfix dormfix
WORKDIR /app
COPY --from=build --chown=dormfix:dormfix /workspace/build/libs/dormfix.jar /app/dormfix.jar
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=3s --start-period=60s --retries=3 \
  CMD curl --fail --silent http://127.0.0.1:8080/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75.0", "-jar", "/app/dormfix.jar"]
