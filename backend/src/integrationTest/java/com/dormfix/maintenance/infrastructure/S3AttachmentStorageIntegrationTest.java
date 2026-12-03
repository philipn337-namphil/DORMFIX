package com.dormfix.maintenance.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dormfix.maintenance.application.AttachmentStorage.PresignedDownload;
import com.dormfix.maintenance.application.AttachmentStorage.PresignedUpload;
import com.dormfix.maintenance.application.AttachmentStorage.StoredObject;
import com.dormfix.maintenance.application.AttachmentStorageUnavailableException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.localstack.LocalStackContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

/**
 * The real S3 adapter against LocalStack with signature validation on, so a presigned URL is
 * checked the way S3 checks it: the upload is bound to the signed content type and size.
 */
@Testcontainers
class S3AttachmentStorageIntegrationTest {
    private static final String BUCKET = "dormfix-attachments-test";
    private static final byte[] PNG = "fake png bytes for the test".getBytes();

    @Container
    static final LocalStackContainer S3 = new LocalStackContainer(
            DockerImageName.parse("localstack/localstack:4"))
            .withServices(LocalStackContainer.Service.S3)
            .withEnv("S3_SKIP_SIGNATURE_VALIDATION", "0");

    private static S3Client client;
    private static S3Presigner presigner;
    private final HttpClient http = HttpClient.newHttpClient();

    @BeforeAll
    static void createBucket() {
        var credentials = StaticCredentialsProvider.create(
                AwsBasicCredentials.create(S3.getAccessKey(), S3.getSecretKey()));
        Region region = Region.of(S3.getRegion());
        URI endpoint = S3.getEndpoint();
        client = S3Client.builder().endpointOverride(endpoint).region(region)
                .credentialsProvider(credentials).forcePathStyle(true).build();
        presigner = S3Presigner.builder().endpointOverride(endpoint).region(region)
                .credentialsProvider(credentials)
                .serviceConfiguration(software.amazon.awssdk.services.s3.S3Configuration.builder()
                        .pathStyleAccessEnabled(true).build())
                .build();
        client.createBucket(b -> b.bucket(BUCKET));
    }

    private S3AttachmentStorage storage() {
        return new S3AttachmentStorage(client, presigner, BUCKET);
    }

    private static String key() {
        return "requests/1/attachments/2/" + UUID.randomUUID();
    }

    @Test
    void anUploadThroughThePresignedUrlIsDescribedWithWhatTheStoreHolds() throws Exception {
        String key = key();
        PresignedUpload upload = storage().presignUpload(key, "image/png", PNG.length,
                Duration.ofMinutes(10));

        assertThat(upload.method()).isEqualTo("PUT");
        assertThat(upload.headers()).containsEntry("Content-Type", "image/png");
        assertThat(upload.expiresAt()).isAfter(java.time.Instant.now());
        assertThat(put(upload, "image/png", PNG).statusCode()).isEqualTo(200);

        Optional<StoredObject> stored = storage().describe(key);
        assertThat(stored).contains(new StoredObject(PNG.length, "image/png"));
    }

    @Test
    void anUploadArrivesTaggedPendingAndRegistrationRetagsItRegistered() throws Exception {
        String key = key();
        PresignedUpload upload = storage().presignUpload(key, "image/png", PNG.length,
                Duration.ofMinutes(10));

        assertThat(upload.headers()).containsEntry("x-amz-tagging", "upload-state=pending");
        assertThat(put(upload, "image/png", PNG).statusCode()).isEqualTo(200);
        assertThat(uploadState(key)).isEqualTo("pending");

        storage().markRegistered(key);

        assertThat(uploadState(key)).isEqualTo("registered");
    }

    @Test
    void theStoreRejectsAnUploadThatDropsTheSignedPendingTag() throws Exception {
        String key = key();
        PresignedUpload upload = storage().presignUpload(key, "image/png", PNG.length,
                Duration.ofMinutes(10));

        HttpResponse<String> untagged = http.send(HttpRequest.newBuilder(URI.create(upload.url()))
                .header("Content-Type", "image/png")
                .PUT(HttpRequest.BodyPublishers.ofByteArray(PNG)).build(),
                HttpResponse.BodyHandlers.ofString());

        assertThat(untagged.statusCode()).isEqualTo(403);
        assertThat(storage().describe(key)).isEmpty();
    }

    @Test
    void aRetagThatTheStoreRefusesIsReportedAsUnavailable() {
        S3AttachmentStorage wrong = new S3AttachmentStorage(client, presigner, "no-such-bucket");

        assertThatThrownBy(() -> wrong.markRegistered(key()))
                .isInstanceOf(AttachmentStorageUnavailableException.class);
    }

    @Test
    void theStoreRejectsAnUploadWhoseContentTypeDiffersFromTheSignedOne() throws Exception {
        String key = key();
        PresignedUpload upload = storage().presignUpload(key, "image/png", PNG.length,
                Duration.ofMinutes(10));

        assertThat(put(upload, "application/pdf", PNG).statusCode()).isEqualTo(403);
        assertThat(storage().describe(key)).isEmpty();
    }

    @Test
    void theStoreRejectsAnUploadWhoseSizeDiffersFromTheSignedOne() throws Exception {
        String key = key();
        PresignedUpload upload = storage().presignUpload(key, "image/png", PNG.length,
                Duration.ofMinutes(10));
        byte[] bigger = (new String(PNG) + " with extra bytes").getBytes();

        assertThat(put(upload, "image/png", bigger).statusCode()).isEqualTo(403);
        assertThat(storage().describe(key)).isEmpty();
    }

    @Test
    void aKeyThatWasNeverUploadedIsDescribedAsEmpty() {
        assertThat(storage().describe(key())).isEmpty();
    }

    @Test
    void theDownloadUrlServesTheObjectUnderTheOriginalFilename() throws Exception {
        String key = key();
        put(storage().presignUpload(key, "image/png", PNG.length, Duration.ofMinutes(10)),
                "image/png", PNG);

        PresignedDownload download = storage().presignDownload(key, "천장 누수 사진.png",
                Duration.ofMinutes(5));
        HttpResponse<byte[]> response = http.send(HttpRequest.newBuilder(URI.create(download.url()))
                .GET().build(), HttpResponse.BodyHandlers.ofByteArray());

        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.body()).isEqualTo(PNG);
        assertThat(response.headers().firstValue("Content-Disposition").orElse(""))
                .startsWith("attachment").contains("filename*=UTF-8''")
                .contains("%EC%B2%9C%EC%9E%A5");
    }

    @Test
    void aMissingOrUnreachableBucketIsReportedAsUnavailableNotAsAMissingObject() {
        S3AttachmentStorage wrong = new S3AttachmentStorage(client, presigner, "no-such-bucket");

        assertThatThrownBy(() -> wrong.describe(key()))
                .isInstanceOf(AttachmentStorageUnavailableException.class);
    }

    /**
     * Sends what a client sends: the signed headers from the presign, with the content type under
     * test. Content-Length comes from the body, since the JDK client sets it itself.
     */
    private HttpResponse<String> put(PresignedUpload upload, String contentType, byte[] body)
            throws Exception {
        HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(upload.url()))
                .header("Content-Type", contentType)
                .PUT(HttpRequest.BodyPublishers.ofByteArray(body));
        upload.headers().forEach((name, value) -> {
            if (!name.equalsIgnoreCase("Content-Type") && !name.equalsIgnoreCase("Content-Length")) {
                request.header(name, value);
            }
        });
        return http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String uploadState(String key) {
        return client.getObjectTagging(b -> b.bucket(BUCKET).key(key)).tagSet().stream()
                .filter(tag -> tag.key().equals("upload-state")).map(tag -> tag.value())
                .findFirst().orElse(null);
    }
}
