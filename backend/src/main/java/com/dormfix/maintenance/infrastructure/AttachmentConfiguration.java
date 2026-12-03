package com.dormfix.maintenance.infrastructure;

import com.dormfix.maintenance.application.AttachmentPolicy;
import com.dormfix.maintenance.application.AttachmentStorage;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import software.amazon.awssdk.auth.credentials.DefaultCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

@Configuration
@EnableConfigurationProperties({AttachmentProperties.class, AttachmentStorageProperties.class})
class AttachmentConfiguration {
    @Bean
    AttachmentPolicy attachmentPolicy(AttachmentProperties properties) {
        return new AttachmentPolicy(properties.maxFileSizeBytes(),
                properties.allowedContentTypes(), properties.maxAttachmentsPerRequest(),
                properties.uploadUrlLifetime(), properties.downloadUrlLifetime());
    }

    /**
     * Fail-closed unless S3 is selected on purpose. An S3 selection must name its bucket and
     * region, or the application refuses to start instead of answering half the calls.
     */
    @Bean
    AttachmentStorage attachmentStorage(AttachmentStorageProperties storage) {
        return switch (storage.type()) {
            case UNAVAILABLE -> new UnavailableAttachmentStorage();
            case S3 -> s3(storage);
        };
    }

    private static S3AttachmentStorage s3(AttachmentStorageProperties storage) {
        if (isBlank(storage.bucket()) || isBlank(storage.region())) {
            throw new IllegalStateException(
                    "dormfix.attachments.storage.bucket and region are required for type s3");
        }
        Region region = Region.of(storage.region());
        var credentials = DefaultCredentialsProvider.builder().build();
        S3Configuration s3Configuration = S3Configuration.builder()
                .pathStyleAccessEnabled(storage.pathStyle()).build();
        var client = S3Client.builder().region(region).credentialsProvider(credentials)
                .serviceConfiguration(s3Configuration);
        var presigner = S3Presigner.builder().region(region).credentialsProvider(credentials)
                .serviceConfiguration(s3Configuration);
        if (storage.endpoint() != null) {
            client.endpointOverride(storage.endpoint());
            presigner.endpointOverride(storage.endpoint());
        }
        return new S3AttachmentStorage(client.build(), presigner.build(), storage.bucket());
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
