package com.dormfix.maintenance.infrastructure;

import com.dormfix.maintenance.application.AttachmentStorage;
import com.dormfix.maintenance.application.AttachmentStorageUnavailableException;
import java.time.Duration;
import java.util.Optional;

/**
 * The default adapter, in effect unless S3 is explicitly configured (ADR-027). Every call fails, so the
 * attachment paths answer 503 instead of pretending. It must never be replaced by a stub that
 * reports success: an always-present object would let anyone register metadata for a file that
 * was never uploaded.
 */
class UnavailableAttachmentStorage implements AttachmentStorage {
    @Override
    public PresignedUpload presignUpload(String objectKey, String contentType, long fileSize,
            Duration lifetime) {
        throw new AttachmentStorageUnavailableException();
    }

    @Override
    public Optional<StoredObject> describe(String objectKey) {
        throw new AttachmentStorageUnavailableException();
    }

    @Override
    public void markRegistered(String objectKey) {
        throw new AttachmentStorageUnavailableException();
    }

    @Override
    public PresignedDownload presignDownload(String objectKey, String originalFilename,
            Duration lifetime) {
        throw new AttachmentStorageUnavailableException();
    }
}
