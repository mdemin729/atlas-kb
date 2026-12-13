---
title: Lambda events serde
summary: How aws-lambda-events-serde registers Micronaut Serde (de)serialization for aws-lambda-java-events classes via @SerdeImport and plugs it into Lambda's CustomPojoSerializer SPI.
order: 60
sources:
  - aws-lambda-events-serde/build.gradle.kts
  - aws-lambda-events-serde/src/main/java/io/micronaut/aws/lambda/events/serde
  - aws-lambda-events-serde/src/main/resources/META-INF/services/com.amazonaws.services.lambda.runtime.CustomPojoSerializer
  - function-aws/src/main/java/io/micronaut/function/aws/JsonMapperCustomPojoSerializer.java
---

# Lambda events serde

`aws-lambda-events-serde` makes the event classes of `com.amazonaws:aws-lambda-java-events` (third-party types that Micronaut cannot annotate) usable with Micronaut Serde, so Lambda handlers can receive and return them without reflection or Jackson. The module is small: about 65 near-empty Java classes in `io.micronaut.aws.lambda.events.serde`, one SPI registration file and one real class, `SerdeCustomPojoSerializer`.

## How it works

```mermaid
flowchart LR
    rt["Lambda Java runtime"] -->|"ServiceLoader"| spi["META-INF/services file"]
    spi --> scps["SerdeCustomPojoSerializer"]
    scps -->|"extends"| base["JsonMapperCustomPojoSerializer (function-aws)"]
    scps -->|"ObjectMapper.create with package name"| om["Micronaut Serde ObjectMapper"]
    imports["*Serde classes with @SerdeImport"] -->|"scanned by that package"| om
    om -->|"fromJson / toJson"| ev["aws-lambda-java-events POJOs"]
```

1. `aws-lambda-events-serde/src/main/resources/META-INF/services/com.amazonaws.services.lambda.runtime.CustomPojoSerializer` names `io.micronaut.aws.lambda.events.serde.SerdeCustomPojoSerializer`. The Lambda Java runtime loads it through `ServiceLoader` and uses it instead of its built-in serialization for handler input and output.
2. `SerdeCustomPojoSerializer` (`aws-lambda-events-serde/src/main/java/io/micronaut/aws/lambda/events/serde/SerdeCustomPojoSerializer.java:33`) extends `JsonMapperCustomPojoSerializer` from `function-aws` and overrides only `createDefault()`. It returns `ObjectMapper.create(Collections.emptyMap(), "io.micronaut.aws.lambda.events.serde")`, i.e. a standalone Serde `ObjectMapper` (no `ApplicationContext`) that also scans the module's own package for `@SerdeImport` declarations.
3. The base class `JsonMapperCustomPojoSerializer` (`function-aws/src/main/java/io/micronaut/function/aws/JsonMapperCustomPojoSerializer.java:37`) implements `fromJson(InputStream|String, Type)` and `toJson(value, OutputStream, Type)` by delegating to the `JsonMapper` with `Argument.of(type)`; any `IOException` becomes `CustomPojoSerializerException`. Without this module its default `createDefault()` picks the first `JsonMapperSupplier` found by `ServiceLoader` (ordered by `OrderUtil.COMPARATOR`) and throws `IllegalStateException("No JsonMapper implementation found")` if none exists.

The comment in the base class says the point is to avoid "paying a double hit on performance": the Lambda runtime would otherwise bring its own serialization library in addition to the one the application uses.

## The `*Serde` classes

Each class is an empty holder annotated with one or more `@SerdeImport`, which tells the Serde annotation processor to generate a serializer/deserializer for a foreign class at compile time. Example, `APIGatewayProxyRequestEventSerde.java`:

```java
@SerdeImport(APIGatewayProxyRequestEvent.RequestIdentity.class)
@SerdeImport(APIGatewayProxyRequestEvent.ProxyRequestContext.class)
@SerdeImport(APIGatewayProxyRequestEvent.class)
final class APIGatewayProxyRequestEventSerde { }
```

Nested static classes of an event need their own `@SerdeImport` line; the classes are not discovered transitively.

### Mixins

17 of the files pass `mixin = ...` (29 occurrences). Two kinds exist:

- Mixins supplied by the AWS library, from `com.amazonaws.services.lambda.runtime.serialization.events.mixins` (for example `KinesisEventMixin` in `KinesisEventSerde.java`, `ConnectEventMixin` and its nested `*Mixin` types in `ConnectEventSerde.java`). They carry the JSON property names and formats the AWS runtime itself uses, so the output matches the AWS serializer.
- A local mixin where the AWS library has none: `S3EventNotificationSerde.S3EventNotificationMixin` declares `@JsonProperty("Records") List<S3EventNotificationRecord> getRecords()` so the capitalised `Records` key maps correctly.

### Coverage by family

| Family | Examples of `*Serde` classes |
|---|---|
| API Gateway and ALB | `APIGatewayProxyRequestEventSerde`, `APIGatewayProxyResponseEventSerde`, `APIGatewayV2HTTPEventSerde`, `APIGatewayV2HTTPResponseSerde`, `APIGatewayV2ProxyRequestEventSerde`, `APIGatewayV2WebSocketEventSerde`, `APIGatewayCustomAuthorizerEventSerde`, `APIGatewayV2CustomAuthorizerEventSerde`, `ApplicationLoadBalancerRequestEventSerde`, `ApplicationLoadBalancerResponseEventSerde` |
| Auth and policy | `IamPolicyResponseSerde`, `IamPolicyResponseV1Serde`, `SimpleIAMPolicyResponseSerde`, `AppSyncLambdaAuthorizerEventSerde`, `AppSyncLambdaAuthorizerResponseSerde` |
| Cognito | `CognitoEventSerde` and ten `CognitoUserPool*EventSerde` trigger types (pre-sign-up, post-confirmation, define/create/verify auth challenge, migrate user, custom message, pre-token-generation, and others) |
| Storage and streaming | `S3EventSerde`, `S3EventNotificationSerde`, `S3ObjectEntitySerde`, `S3BatchEventSerde`, `S3BatchResponseSerde`, `S3ObjectLambdaEventSerde`, `DynamodbEventSerde`, `DynamodbTimeWindowEventSerde`, `KinesisEventSerde`, `KinesisTimeWindowEventSerde`, `KinesisFirehoseEventSerde`, five `KinesisAnalytics*Serde` |
| Messaging | `SQSEventSerde`, `SQSBatchResponseSerde`, `SNSEventSerde`, `KafkaEventSerde`, `ActiveMQEventSerde`, `RabbitMQEventSerde`, `StreamsEventResponseSerde`, `TimeWindowEventResponseSerde` |
| Other | `ScheduledEventSerde`, `CloudFormationCustomResourceEventSerde`, `CloudFrontEventSerde`, `CloudWatchLogsEventSerde`, `CodeCommitEventSerde`, `ConfigEventSerde`, `ConnectEventSerde`, `IoTButtonEventSerde`, `LexEventSerde`, `LambdaDestinationEventSerde`, `SecretsManagerRotationEventSerde`, `ResponseElementsEntitySerde` |

### `JodaDateTimeSerde`

The only hand-written serde. `JodaDateTimeSerde` is a `@Singleton` `NullableSerde<DateTime>` guarded by `@Requires(classes = DateTime.class)`, with `@TypeHint` for Joda formatter classes (native image). It delegates to the AWS library's `SerializeUtil.serializeDateTime` / `deserializeDateTime` so that dates inside events (older event types use Joda `DateTime`) use the same string format as the AWS serializer. It is a bean in the module's package; whether the standalone `ObjectMapper.create(...)` in `SerdeCustomPojoSerializer` picks it up the same way as in an `ApplicationContext` is not determined from the repository.

## Build and tests

`aws-lambda-events-serde/build.gradle.kts`:

- `annotationProcessor(mnSerde.micronaut.serde.processor)` generates the serializers from the `@SerdeImport` declarations.
- `api(mnSerde.micronaut.serde.api)` and `api(libs.managed.aws.lambda.events)`: consumers get both on their compile classpath.
- `implementation(projects.micronautFunctionAws)` supplies `JsonMapperCustomPojoSerializer`; `implementation(libs.managed.aws.lambda.java.serialization)` supplies `SerializeUtil` and the mixins.
- Tests use `micronaut-serde-jackson` and assertj.

Unit tests live in `aws-lambda-events-serde/src/test/groovy/...` (for example `AllAwsLambdaEventsSpec.groovy`, `CustomPojoSerializerUtils.groovy`) and round-trip the JSON samples in `src/test/resources` (about 70 files, one per event type). Root-level suites `test-suite-aws-lambda-events`, `test-suite-aws-lambda-events-jacksondatabind` and `test-suite-aws-lambda-events-serde` exercise the module from an application's point of view; their contents were not read.

## Using it

Adding the dependency is enough: the SPI file activates the serializer for any handler whose input or output type is an AWS event class. The user guide topic is `src/main/docs/guide/lambda/eventsLambdaSerde.adoc`. For handlers built on `function-aws` the same `JsonMapperCustomPojoSerializer` base class is what ties the runtime's POJO serialization to Micronaut's JSON mapper; see [Lambda functions](lambda-functions.md).
