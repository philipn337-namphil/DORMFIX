package com.dormfix.test;

import com.dormfix.maintenance.application.AttachmentStorage;
import com.dormfix.maintenance.application.AttachmentStorageUnavailableException;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory object store for integration tests. It lives in the test source set only: the
 * application ships a fail-closed adapter, and a store that always reports success must never be
 * reachable outside tests. A test simulates the client upload with {@link #upload}. Like the S3
 * adapter (ADR-034), every upload starts tagged pending and registration retags it registered.
 */
public class FakeAttachmentStorage implements AttachmentStorage {
    public static final String PENDING = "pending";
    public static final String REGISTERED = "registered";

    private final Map<String, StoredObject> objects = new ConcurrentHashMap<>();
    private final Map<String, String> states = new ConcurrentHashMap<>();
    private final Set<String> failingRetags = ConcurrentHashMap.newKeySet();

    public void upload(String objectKey, long size, String contentType) {
        objects.put(objectKey, new StoredObject(size, contentType));
        states.put(objectKey, PENDING);
    }

    /** The upload state tag of the object, or null when nothing was uploaded. */
    public String uploadState(String objectKey) {
        return states.get(objectKey);
    }

    /** Makes the store fail when registration retags this key. */
    public void failRetagOf(String objectKey) {
        failingRetags.add(objectKey);
    }

    @Override
    public PresignedUpload presignUpload(String objectKey, String contentType, long fileSize,
            Duration lifetime) {
        return new PresignedUpload("https://storage.invalid/upload/" + objectKey + "?sig=fake",
                "PUT", Map.of("Content-Type", contentType, "Content-Length",
                        Long.toString(fileSize), "x-amz-tagging", "upload-state=pending"),
                Instant.now().plus(lifetime));
    }

    @Override
    public Optional<StoredObject> describe(String objectKey) {
        return Optional.ofNullable(objects.get(objectKey));
    }

    @Override
    public void markRegistered(String objectKey) {
        if (failingRetags.contains(objectKey) || !objects.containsKey(objectKey)) {
            throw new AttachmentStorageUnavailableException();
        }
        states.put(objectKey, REGISTERED);
    }

    @Override
    public PresignedDownload presignDownload(String objectKey, String originalFilename,
            Duration lifetime) {
        return new PresignedDownload("https://storage.invalid/download/" + objectKey + "?sig=fake",
                Instant.now().plus(lifetime));
    }
}
