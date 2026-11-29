---
title: Auto-configuration and bean creation
summary: How HmppsSqsConfiguration, HmppsQueueFactory and HmppsTopicFactory turn hmpps.sqs properties into SQS/SNS clients, listener factories and health indicators, with bean names, conditions and override rules.
order: 40
sources:
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsTopicFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/SqsClientFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/SnsClientFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueue.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueSqsListenerContainerFactory.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsQueueHealth.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsTopicHealth.kt
  - hmpps-sqs-spring-boot-autoconfigure/src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports
---

# Auto-configuration and bean creation

## Entry point

`META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` lists one class, `uk.gov.justice.hmpps.sqs.HmppsSqsConfiguration`. (A stale `out/production/resources/META-INF/spring.factories` in the module is an IDE build output, not a source file.)

`HmppsSqsConfiguration` (`hmpps-sqs-spring-boot-autoconfigure/src/main/kotlin/uk/gov/justice/hmpps/sqs/HmppsSqsConfiguration.kt:58-128`):

- `@EnableConfigurationProperties(HmppsSqsProperties::class)`. See [Configuration](../configuration.md).
- `@AutoConfigureBefore(WebFluxAutoConfiguration, WebMvcAutoConfiguration)`.
- `@Import(SqsBootstrapConfiguration::class)` registers `@SqsListener` annotation processing from Spring Cloud AWS without that project's client auto-configuration, which is excluded in the Gradle dependencies.

## Beans declared by `HmppsSqsConfiguration`

All are `@ConditionalOnMissingBean` except `configurer`, so a consumer can replace any of them.

| Bean | Type | Condition | Purpose |
|---|---|---|---|
| `hmppsBlockingHealthContributorRegistry` | `HmppsBlockingHealthContributorRegistry` | servlet app | Registers health contributors in `HealthContributorRegistry` if the name is not already taken. |
| `hmppsReactiveHealthContributorRepository` | `HmppsReactiveHealthContributorRepository` | reactive app | Same, adapting to `ReactiveHealthContributor`. |
| `hmppsTopicFactory` | `HmppsTopicFactory` | — | Builds `HmppsTopic`s. |
| `hmppsQueueFactory` | `HmppsQueueFactory` | — | Builds `HmppsQueue`s. |
| `hmppsErrorVisibilityHandler` | `HmppsErrorVisibilityHandler` | — | Retry back-off on listener errors. See [Messaging](messaging.md). |
| `hmppsQueueService` | `HmppsQueueService` | — | Creates all topics and queues on construction. It is the lookup registry and holds the DLQ/purge logic. |
| `hmppsQueueResource` | `HmppsQueueResource` | servlet app and a queue other than `audit` exists | Admin endpoints. See [Queue admin](queue-admin.md). |
| `hmppsReactiveQueueResource` | `HmppsReactiveQueueResource` | reactive app and a queue other than `audit` exists | Reactive admin endpoints. |
| `hmppsQueueContainerFactoryProxy` | `HmppsQueueSqsListenerContainerFactory` | `@DependsOn("hmppsQueueService")` | The factory named in `@SqsListener(factory = ...)`. |
| `hmppsAuditService` | `HmppsAuditService` | a queue with id `audit` exists | Audit publisher. |
| `configurer` | `SqsListenerConfigurer` | always | Sets `LegacyJackson2MessageConverterMigration(objectMapper)` on listener message conversion. |

`ConditionalOnNonAuditQueueDefinition` and `ConditionalOnAuditQueueDefinition` bind `hmpps.sqs` with `Binder` directly from the environment, because they run before the properties bean exists (`HmppsSqsConfiguration.kt:130-148`). The `TelemetryClient` parameters are nullable, so the library works without Application Insights on the classpath context.

## Beans registered dynamically per queue / topic

`HmppsQueueService` calls `HmppsTopicFactory.createHmppsTopics` and then `HmppsQueueFactory.createHmppsQueues(properties, topics)`. These register singletons by name:

| Name | Type | Created by |
|---|---|---|
| `<topicId>-sns-client` | `SnsAsyncClient` | `HmppsTopicFactory.getOrDefaultSnsAsyncClient` |
| `<queueId>-sqs-dlq-client` | `SqsAsyncClient` (only if `dlqName` set) | `HmppsQueueFactory.getOrDefaultSqsDlqClient` |
| `<queueId>-sqs-client` | `SqsAsyncClient` | `HmppsQueueFactory.getOrDefaultSqsClient` |
| `<queueId>-sqs-listener-factory` | `HmppsQueueDestinationContainerFactory` | `HmppsQueueFactory.createSqsListenerContainerFactory` |
| health contributor `<queueId>-health` / `<topicId>-health` | `HmppsQueueHealth` / `HmppsTopicHealth` | registered in the actuator registry, not as beans |

**Override rule:** `getOrDefaultBean` first tries `context.beanFactory.getBean(name)`. Only if that fails does it create and `registerSingleton` the default (`HmppsQueueFactory.kt:62-65`). Health contributors are skipped if one with the same name is already registered. Health ids and topic ids share the `-health` namespace, so a queue and a topic with the same id would collide; the first registered (topics) wins. This is inferred from the code and no test was found for it.

`HmppsQueueFactory` also exposes `createSqsAsyncClient` and `createSqsAsyncDlqClient` publicly so tests can build overriding beans. See `test-app/src/test/kotlin/uk/gov/justice/digital/hmpps/templatepackagename/integration/IntegrationTestBase.kt:160-177`.

## Client construction

`SqsClientFactory` and `SnsClientFactory` are near-identical (`SqsClientFactory.kt`, `SnsClientFactory.kt`):

| Provider | Credentials | Endpoint | Interceptor |
|---|---|---|---|
| `aws`, `useWebToken=true` | `DefaultCredentialsProvider` | AWS regional default | `TraceInjectingExecutionInterceptor` if `propagateTracing` |
| `aws`, `useWebToken=false` | `StaticCredentialsProvider` with configured key/secret | AWS regional default | same |
| `localstack` | static `any`/`any` | `localstackUrl` | same |

## LocalStack provisioning

When `provider=localstack`:

1. **Topics**: `createTopic` with the name parsed from the ARN. FIFO topics get `FifoTopic=true` and `ContentBasedDeduplication=true` (`HmppsTopicFactory.kt:44-60`).
2. **DLQ**: `createQueue(dlqName)` with `FifoQueue=true` if the main queue is FIFO.
3. **Main queue**: if there is a DLQ, look up its ARN and create the queue with `RedrivePolicy {"deadLetterTargetArn":..., "maxReceiveCount": dlqMaxReceiveCount}` and `VisibilityTimeout`. Otherwise create it plain (`HmppsQueueFactory.kt:134-160`).
4. **Subscription**: if `subscribeTopicId` matches a topic, `subscribe` with protocol `sqs`, the queue ARN, and `FilterPolicy` if `subscribeFilter` is set. The queue URL used to fetch the ARN is built as `<localstackUrl>/000000000000/<queueName>` (`HmppsQueueFactory.kt:162-187`).

All of this uses `runBlocking` during bean creation. Calls are idempotent at the LocalStack level, so a reused queue name in a new test context is fine.

## `HmppsQueue` and `HmppsTopic`

`HmppsTopic(id, arn, snsClient)` is a plain holder. `HmppsQueue(id, sqsClient, queueName, sqsDlqClient?, dlqName?)` resolves its derived values **lazily** with blocking SDK calls (`HmppsQueue.kt:26-54`): `queueUrl`, `queueArn`, `dlqUrl`, `dlqArn`, and `maxReceiveCount`, which is parsed from the main queue's `RedrivePolicy`. A failure is logged and gives `null`. The first access to any of these makes an SQS call, so a missing queue surfaces at first use, not at start-up.

## Listener container factory proxy

Each queue gets a `SqsMessageListenerContainerFactory<Any>` built with:

- its `sqsClient`;
- `TraceExtractingMessageInterceptor(jsonMapper, propagateTracing)`;
- an `ErrorHandler` that calls `HmppsErrorVisibilityHandler.setErrorVisibilityTimeout(message, queue)` and rethrows (`HmppsQueueFactory.kt:71-85`).

`HmppsQueueSqsListenerContainerFactory` (bean `hmppsQueueContainerFactoryProxy`) extends `SqsMessageListenerContainerFactory`. In `createContainerInstance` it delegates to the factory whose `destination` (queueId) is in `endpoint.logicalNames`, or throws `SqsListenerContainerFactoryMissingException`. In `configureAbstractContainer` it replaces each logical name with `hmpps.sqs.queues.<id>.queueName` (`HmppsQueueSqsListenerContainerFactory.kt:22-35`). To configure a listener differently, a consumer declares its own `SqsMessageListenerContainerFactory` and names it on `@SqsListener`.

## Health indicators

`HmppsQueueHealth` (`HmppsQueueHealth.kt`) calls `GetQueueAttributes(ALL)` on the queue and the DLQ:

| Detail | Source |
|---|---|
| `queueName`, `messagesOnQueue`, `messagesInFlight` | main queue attributes |
| `dlqName`, `messagesOnDlq`, `dlqStatus` | DLQ attributes (only if `dlqName` set) |

Status is `DOWN` if any call fails. It is also `DOWN` if a DLQ is configured but the main queue has no `RedrivePolicy`, which gives `MissingRedrivePolicyException` and sets `dlqStatus` to `DOWN`.

`HmppsTopicHealth` calls `GetTopicAttributes` and reports `topicArn`, `subscriptionsConfirmed` and `subscriptionsPending`. It goes `DOWN` on any exception.
