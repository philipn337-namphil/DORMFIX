package com.dormfix.maintenance.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import com.dormfix.maintenance.application.AttachmentStorage;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/**
 * Storage selection stays fail-closed: without explicit S3 configuration the unavailable adapter is
 * in effect, and an S3 selection without a bucket refuses to start rather than half-working.
 */
class AttachmentStorageConfigurationTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(AttachmentConfiguration.class);

    @Test
    void withoutConfigurationTheFailClosedAdapterIsUsed() {
        runner.run(context -> assertThat(context.getBean(AttachmentStorage.class))
                .isInstanceOf(UnavailableAttachmentStorage.class));
    }

    @Test
    void anExplicitS3SelectionWithABucketUsesTheS3Adapter() {
        runner.withPropertyValues("dormfix.attachments.storage.type=s3",
                        "dormfix.attachments.storage.bucket=dormfix-attachments",
                        "dormfix.attachments.storage.region=ap-northeast-2")
                .run(context -> assertThat(context.getBean(AttachmentStorage.class))
                        .isInstanceOf(S3AttachmentStorage.class));
    }

    @Test
    void anS3SelectionWithoutABucketRefusesToStart() {
        runner.withPropertyValues("dormfix.attachments.storage.type=s3",
                        "dormfix.attachments.storage.region=ap-northeast-2")
                .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void anUnknownStorageTypeRefusesToStart() {
        runner.withPropertyValues("dormfix.attachments.storage.type=dropbox")
                .run(context -> assertThat(context).hasFailed());
    }
}
