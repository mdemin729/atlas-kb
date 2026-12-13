---
title: Alexa support (aws-alexa, aws-alexa-httpserver, function-aws-alexa)
summary: Assembling Alexa skills from handler/interceptor beans and hosting them as a Lambda (AlexaFunction) or an HTTPS webhook (SkillController with signature and timestamp verifiers).
order: 80
sources:
  - aws-alexa/src/main/java/io/micronaut/aws/alexa/builders/DefaultAlexaSkillBuilder.java
  - aws-alexa/src/main/java/io/micronaut/aws/alexa/builders/StandardSkillFactory.java
  - aws-alexa/src/main/java/io/micronaut/aws/alexa/builders/MissingAlexaSkillConfigurationSkillFactory.java
  - aws-alexa/src/main/java/io/micronaut/aws/alexa/conf/AlexaSkillConfigurationProperties.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/AskHttpServerConstants.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/verifiers/SkillRequestSignatureVerifier.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/verifiers/RequestSignatureCheckSystemPropertyCondition.java
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/services/DefaultRequestEnvelopeService.java
  - function-aws-alexa/src/main/java/io/micronaut/function/aws/alexa/AlexaFunction.java
---

# Alexa support

Three modules integrate the Alexa Skills Kit SDK for Java (`com.amazon.alexa:ask-sdk-core`, version `2.86.0` in `gradle/libs.versions.toml`) with Micronaut.

| Module | Responsibility |
|---|---|
| `aws-alexa` | Skill assembly from beans, skill configuration, SSML builder, flash briefing model, locale resolution |
| `function-aws-alexa` | `AlexaFunction` — host skills as a Lambda `RequestStreamHandler` |
| `aws-alexa-httpserver` | `SkillController` — host skills as an HTTPS endpoint on any Micronaut HTTP server, with request verification |

All three exclude the vulnerable transitive `jackson-core` (and `commons-io` for Lambda support) and pin patched versions through dependency constraints.

## Building skills from beans (aws-alexa)

The ASK SDK's `RequestHandler`, `ExceptionHandler`, `RequestInterceptor` and `ResponseInterceptor` implementations are simply declared as Micronaut beans.

- `AlexaSkillConfigurationProperties` is an `@EachProperty("alexa.skills")` with `skill-id` and `enabled`; the bean name is the skill name.
- `DefaultAlexaSkillBuilder` (`aws-alexa/src/main/java/io/micronaut/aws/alexa/builders/DefaultAlexaSkillBuilder.java:48`) groups beans per skill: beans qualified `@Named("<skill name>")` go to that skill only; unqualified beans are added to **every** skill. Within a skill, beans are sorted by `OrderUtil.COMPARATOR` (`@Order`). It calls `withSkillId(...)` when configuration is present.
- `StandardSkillFactory` creates one `AlexaSkill` and one ASK `Skill` per `AlexaSkillConfiguration` (`@EachBean`), using the `SkillBuilderProvider` bean (`StandardSkillBuilderProvider` by default) to obtain the ASK `SkillBuilder`.
- `MissingAlexaSkillConfigurationSkillFactory` creates a single unconfigured skill (no skill id, unqualified beans only) when no `alexa.skills.*` configuration exists.

Other public pieces:

| Package | Contents |
|---|---|
| `io.micronaut.aws.alexa.ssml` | `Ssml` fluent builder and enums (`AmazonEffect`, `AmazonEmotion`, `BreakStrength`, `InterpretAs`, `ProsodyRate`, `Voice`, ...) |
| `io.micronaut.aws.alexa.flashbriefing` | `FlashBriefingItem` model for flash briefing feeds |
| `io.micronaut.aws.alexa.locale` | `HandlerInputLocaleResolver` chain (`CompositeHandlerInputLocaleResolver`, `DefaultHandlerInputLocaleResolver`, `HandlerInputFixedLocaleResolver`); config `alexa.locale-resolution.*` |
| `io.micronaut.aws.alexa.conf` | `AlexaEnvironment.ENV_ALEXA`, `AlexaIntents` constants |

## Hosting option 1: Lambda (function-aws-alexa)

`AlexaFunction` (`function-aws-alexa/src/main/java/io/micronaut/function/aws/alexa/AlexaFunction.java:44`) is configured as the Lambda handler. Its constructor starts a context with environments `function`, `lambda` and the Alexa environment (eager init), injects itself, collects all `AlexaSkill` beans sorted by order, and wraps them in `MicronautSkillStreamHandler` (an ASK `SkillStreamHandler`). `handleRequest` delegates the raw input/output streams to the ASK SDK. `close()` closes the context.

## Hosting option 2: HTTPS webhook (aws-alexa-httpserver)

`SkillController` is `@Controller("${alexa.endpoint.path:/alexa}")` with one `@Post` method; it is disabled when `alexa.endpoint.enabled=false` and requires a Jackson `tools.jackson.databind.ObjectMapper` bean. The class is inspired by the ASK servlet support module (`SkillServlet`).

```mermaid
sequenceDiagram
    participant alexa as Alexa service
    participant ctl as SkillController
    participant ver as DefaultRequestEnvelopeVerificationService
    participant svc as DefaultRequestEnvelopeService
    participant skill as ASK Skill beans
    alexa->>ctl: POST /alexa with JSON RequestEnvelope
    ctl->>ctl: ObjectMapper reads RequestEnvelope
    ctl->>ver: verify(headers, bytes, envelope)
    ver->>ver: run each SkillServletVerifier
    ctl->>svc: process(envelope)
    loop skills ordered by Order
        svc->>skill: invoke(envelope)
    end
    svc-->>ctl: first non-null ResponseEnvelope
    ctl-->>alexa: 200 ResponseEnvelope or 400
```

### Verifiers

| Verifier | Activation | What it checks |
|---|---|---|
| `SkillRequestSignatureVerifier` | `alexa.verifiers.signature` not `false` **and** `RequestSignatureCheckSystemPropertyCondition` | `SignatureCertChainUrl` must be `https://s3.amazonaws.com/echo.api/...` (default port); downloads the X.509 chain (up to 5 retries, 500 ms apart) and caches the signing certificate per URL, checks validity dates, validates the chain against the JVM default trust store and requires a SAN equal to `echo-api.amazon.com`, then verifies the `Signature` header (`SHA1withRSA`) over the raw body |
| `SkillRequestTimestampVerifier` (via `SkillRequestTimestampVerifierFactory`) | `alexa.verifiers.timestamp` not `false` | Request timestamp within tolerance: default 30 000 ms, max 3 600 000 ms, overridable by system property `com.amazon.speech.speechlet.servlet.timestampTolerance` |

Note on the signature verifier's condition: `RequestSignatureCheckSystemPropertyCondition.matches` returns `true` only when system property `com.amazon.ask.servlet.disableRequestSignatureCheck` parses as `true`, and the verifier bean requires that condition. Read literally, the bean is created only when the "disable" property is `true`, which is the opposite of what the property name and `AskHttpServerConstants` Javadoc describe. Whether this is intended or a bug was not determined from the repository; check `RequestSignatureCheckSystemPropertyCondition.java` and its spec before relying on signature verification.

### Error mapping

| Handler | Exception | Response |
|---|---|---|
| `SecurityExceptionHandler` | `SecurityException` (failed verification) | 400 |
| `AskSdkExceptionHandler` | `AskSdkException` | 500 |
| `SkillController` itself | body not parseable / no skill responded | 400 |

## Related pages

- [Lambda handlers](lambda-handlers.md) for the Lambda environment conventions.
- [Interfaces](../interfaces.md) for the `POST /alexa` endpoint and configuration keys.
