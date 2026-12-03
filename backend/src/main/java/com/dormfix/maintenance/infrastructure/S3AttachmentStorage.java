package com.dormfix.maintenance.infrastructure;

import com.dormfix.maintenance.application.AttachmentStorage;
import com.dormfix.maintenance.application.AttachmentStorageUnavailableException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.HeadObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.Tag;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;

/**
 * The S3 adapter (ADR-008, ADR-027). Uploads are presigned with the declared content type and
 * size in the signature, so S3 itself rejects a different file. Registration trusts only what
 * {@link #describe} reads back. Uploads arrive tagged pending and {@link #markRegistered} retags
 * them, so the bucket lifecycle rule removes only abandoned uploads (ADR-034). Any store failure becomes {@link AttachmentStorageUnavailableException}
 * (503), never a silent "not found", and no URL is ever logged here.
 */
final class S3AttachmentStorage implements AttachmentStorage, AutoCloseable {
    /**
     * ADR-034: the bucket lifecycle rule expires objects tagged pending a day after creation. The
     * tag is signed into the upload, so every presigned upload starts pending.
     */
    static final String UPLOAD_STATE = "upload-state";
    static final String PENDING = "pending";
    static final String REGISTERED = "registered";

    private static final Map<String, String> CANONICAL = Map.of(
            "content-type", "Content-Type", "content-length", "Content-Length");

    private final S3Client client;
    private final S3Presigner presigner;
    private final String bucket;

    S3AttachmentStorage(S3Client client, S3Presigner presigner, String bucket) {
        this.client = client;
        this.presigner = presigner;
        this.bucket = bucket;
    }

    @Override
    public PresignedUpload presignUpload(String objectKey, String contentType, long fileSize,
            Duration lifetime) {
        try {
            PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(objectKey)
                    .contentType(contentType).contentLength(fileSize)
                    .tagging(UPLOAD_STATE + "=" + PENDING).build();
            PresignedPutObjectRequest presigned = presigner.presignPutObject(request -> request
                    .signatureDuration(lifetime).putObjectRequest(put));
            return new PresignedUpload(presigned.url().toString(), "PUT",
                    clientHeaders(presigned.signedHeaders()), presigned.expiration());
        } catch (SdkException error) {
            throw new AttachmentStorageUnavailableException();
        }
    }

    @Override
    public Optional<StoredObject> describe(String objectKey) {
        try {
            HeadObjectResponse head = client.headObject(request -> request.bucket(bucket)
                    .key(objectKey));
            return Optional.of(new StoredObject(head.contentLength(), head.contentType()));
        } catch (NoSuchKeyException error) {
            return missingObjectOrUnavailableStore();
        } catch (S3Exception error) {
            if (error.statusCode() == 404) {
                return missingObjectOrUnavailableStore();
            }
            throw new AttachmentStorageUnavailableException();
        } catch (SdkException error) {
            throw new AttachmentStorageUnavailableException();
        }
    }

    @Override
    public void markRegistered(String objectKey) {
        try {
            client.putObjectTagging(request -> request.bucket(bucket).key(objectKey)
                    .tagging(tagging -> tagging.tagSet(Tag.builder().key(UPLOAD_STATE)
                            .value(REGISTERED).build())));
        } catch (SdkException error) {
            throw new AttachmentStorageUnavailableException();
        }
    }

    @Override
    public PresignedDownload presignDownload(String objectKey, String originalFilename,
            Duration lifetime) {
        try {
            GetObjectRequest get = GetObjectRequest.builder().bucket(bucket).key(objectKey)
                    .responseContentDisposition(attachmentDisposition(originalFilename)).build();
            PresignedGetObjectRequest presigned = presigner.presignGetObject(request -> request
                    .signatureDuration(lifetime).getObjectRequest(get));
            return new PresignedDownload(presigned.url().toString(), presigned.expiration());
        } catch (SdkException error) {
            throw new AttachmentStorageUnavailableException();
        }
    }

    @Override
    public void close() {
        presigner.close();
        client.close();
    }

    /**
     * HEAD answers 404 without a body for a missing key and for a missing bucket alike. Only a
     * reachable bucket makes it a missing object; otherwise the store is misconfigured or down.
     */
    private Optional<StoredObject> missingObjectOrUnavailableStore() {
        try {
            client.headBucket(request -> request.bucket(bucket));
            return Optional.empty();
        } catch (SdkException error) {
            throw new AttachmentStorageUnavailableException();
        }
    }

    /** The headers the client must send exactly; host is set by the client itself. */
    private static Map<String, String> clientHeaders(Map<String, List<String>> signed) {
        Map<String, String> headers = new LinkedHashMap<>();
        signed.forEach((name, values) -> {
            if (!"host".equalsIgnoreCase(name) && !values.isEmpty()) {
                headers.put(CANONICAL.getOrDefault(name.toLowerCase(), name), values.get(0));
            }
        });
        return Map.copyOf(headers);
    }

    /** RFC 6266: an ASCII fallback plus the UTF-8 name, so Korean file names survive download. */
    static String attachmentDisposition(String filename) {
        String ascii = filename.replaceAll("[^\\x20-\\x7E]", "_").replace("\"", "_")
                .replace("\\", "_");
        String encoded = URLEncoder.encode(filename, StandardCharsets.UTF_8).replace("+", "%20");
        return "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encoded;
    }
}
