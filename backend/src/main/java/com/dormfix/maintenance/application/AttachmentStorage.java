package com.dormfix.maintenance.application;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

/**
 * Boundary to object storage. The application depends on this port only. Implementations must never be called inside a database transaction, and callers
 * must never log the URLs it returns.
 */
public interface AttachmentStorage {
    /**
     * Issues an upload URL bound to the declared content type and size. The object it creates is
     * marked pending, so the store expires it unless registration marks it (ADR-034).
     */
    PresignedUpload presignUpload(String objectKey, String contentType, long fileSize,
            Duration lifetime);

    /** Reports what the store actually holds for the key, or empty when nothing was uploaded. */
    Optional<StoredObject> describe(String objectKey);

    /**
     * Marks an uploaded object as registered so the store keeps it. Registration calls this before
     * it inserts the row; a failure must surface as unavailable, never be ignored.
     */
    void markRegistered(String objectKey);

    PresignedDownload presignDownload(String objectKey, String originalFilename,
            Duration lifetime);

    record PresignedUpload(String url, String method, Map<String, String> headers,
            Instant expiresAt) { }

    record StoredObject(long size, String contentType) { }

    record PresignedDownload(String url, Instant expiresAt) { }
}
