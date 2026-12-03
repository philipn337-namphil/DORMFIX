package com.dormfix.maintenance.infrastructure;

import java.net.URI;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Which object store backs attachments. The default is {@code unavailable}: storage stays
 * fail-closed until it is configured on purpose. {@code endpoint} and {@code pathStyle} exist for
 * S3-compatible test stores; production uses the AWS endpoint for {@code region}. Credentials are
 * never configured here; they come from the default AWS provider chain (an EC2 instance role in
 * production).
 */
@ConfigurationProperties(prefix = "dormfix.attachments.storage")
record AttachmentStorageProperties(
        @DefaultValue("unavailable") Type type,
        String bucket,
        String region,
        URI endpoint,
        @DefaultValue("false") boolean pathStyle) {
    enum Type { UNAVAILABLE, S3 }
}
