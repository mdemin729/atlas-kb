---
title: Alexa skills support
summary: aws-alexa (skill factories wiring handlers per alexa.skills.NAME, locale resolver chain, SSML builder), aws-alexa-httpserver (POST /alexa with signature and timestamp verification) and function-aws-alexa (Lambda entry point).
order: 50
sources:
  - aws-alexa
  - aws-alexa-httpserver
  - function-aws-alexa
---

# Alexa skills support

Built on the Alexa Skills Kit SDK (`com.amazon.ask.*`). A skill (`AlexaSkill` / `Skill`) is assembled from Micronaut beans and can then be hosted either as a Lambda function (`function-aws-alexa`) or as a web endpoint (`aws-alexa-httpserver`).

```mermaid
flowchart TD
    cfg["alexa.skills.NAME config (AlexaSkillConfigurationProperties)"] --> factory["StandardSkillFactory"]
    beans["RequestHandler, ExceptionHandler, interceptor beans"] --> builder["DefaultAlexaSkillBuilder"]
    builder --> factory
    provider["StandardSkillBuilderProvider (Skills.standard)"] --> factory
    factory --> skill["AlexaSkill and Skill beans"]
    skill --> lambda["AlexaFunction (Lambda)"]
    skill --> ctrl["SkillController POST /alexa"]
    alexa["Alexa service"] --> lambda
    alexa --> ctrl
```

## aws-alexa

### Skill assembly (`builders`)

- `SkillBuilderProvider` supplies the ASK `SkillBuilder`. `StandardSkillBuilderProvider` returns `Skills.standard()`; it is `@Secondary` and `@Requires(classes = Skills.class)`, so an application bean of that type replaces it (for example to add DynamoDB persistence or a custom API client).
- `AlexaSkillBuilder` is the strategy that turns a builder plus configuration into a skill; `DefaultAlexaSkillBuilder` is the implementation.
- `StandardSkillFactory` (`@Factory`, requires both beans above) creates one `AlexaSkill` and one `Skill` bean per `AlexaSkillConfiguration` bean (`@EachBean`). The `Skill` method returns `null` if the built `AlexaSkill` is not a `Skill`.
- `MissingAlexaSkillConfigurationSkillFactory` is the opposite case: when there is no `AlexaSkillConfiguration` bean (`@Requires(missingBeans = ...)`), it creates a single `AlexaSkill` and `Skill` singleton with a `null` configuration, so a skill works with no `alexa.skills.*` config at all.

### How handlers are attached

`DefaultAlexaSkillBuilder` (`aws-alexa/src/main/java/io/micronaut/aws/alexa/builders/DefaultAlexaSkillBuilder.java:48`) collects four kinds of beans from the `ApplicationContext`: `RequestHandler`, `ExceptionHandler`, `RequestInterceptor`, `ResponseInterceptor`. For each configured skill name it looks up beans with `Qualifiers.byName(name)`. Beans that are not named after any configured skill are "unqualified" and attach to every skill; named beans attach only to the skill with that name. Within a skill, each group is sorted with `OrderUtil.COMPARATOR` before being added to the builder, and `skillBuilder.withSkillId(config.getSkillId())` is applied when a configuration exists. So to give a handler to one skill only, annotate it `@Named("<skill name>")`.

### Configuration (`conf`)

| Property | Class | Notes |
|---|---|---|
| `alexa.skills.<name>.skill-id` | `AlexaSkillConfigurationProperties` (`@EachProperty("alexa.skills")`, `@Introspected`) | `@NotBlank` `skillId`; `enabled` flag defaults to `true`; `name` is the key `<name>` |
| `alexa.locale-resolution.fixed` | `HandlerInputLocaleResolutionConfigurationProperties` | optional fixed `Locale`; the Javadoc lists the supported tags (ar-SA, de-DE, en-AU ... pt-BR) |
| `alexa.locale-resolution.default-locale` | same | defaults to `en-US` |

`AlexaEnvironment.ENV_ALEXA` is the environment name `alexa`; `AlexaIntents` holds constants for `AMAZON.StopIntent`, `AMAZON.CancelIntent`, `AMAZON.FallbackIntent`, `AMAZON.HelpIntent`.

### Locale resolution (`locale`)

`HandlerInputLocaleResolver` resolves a `java.util.Locale` from an ASK `HandlerInput`. Three implementations:

- `HandlerInputFixedLocaleResolver`: active only when `alexa.locale-resolution.fixed` is set; order `HIGHEST_PRECEDENCE + 100`, so it wins.
- `DefaultHandlerInputLocaleResolver`: parses `input.getRequest().getLocale()` with `Locale.forLanguageTag`; empty if the tag is blank. Order 50 (`HandlerInputAbstractLocaleResolver.ORDER`).
- `CompositeHandlerInputLocaleResolver`: `@Primary`; asks every resolver in order and returns the first non-empty result. Injecting `HandlerInputLocaleResolver` therefore gives the chain, and the abstract base supplies the configured default locale when nothing resolves.

### SSML and flash briefing

`ssml.Ssml` is a fluent builder over a `StringBuffer` (tags `speak`, `say-as`, `prosody`, `amazon:domain`, `amazon:effect`, `amazon:emotion`, `audio`, `break`, `lang`, `phoneme`, `voice`, `w`, `sub` and others) with typed enums for attribute values (`AmazonDomain`, `AmazonEffect`, `AmazonEmotion`, `BreakStrength`, `InterpretAs`, `ProsodyRate`, `SupportedLang`, `Voice`, ...). `flashbriefing.FlashBriefingItem` is an `@Introspected` bean for flash briefing feed items (`uid`, `updateDate`, `titleText`, `mainText` max 4500 characters, `streamUrl`, `redirectionUrl`) with validation annotations.

## aws-alexa-httpserver

Hosts skills as a normal Micronaut HTTP endpoint. Forked in parts from the ASK `ask-sdk-servlet-support` module (`SkillServlet`, `SkillRequestSignatureVerifier`, constants).

### Request path

`SkillController` (`aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java:53`) is `@Controller("${alexa.endpoint.path:/alexa}")`, active only with a Jackson `tools.jackson.databind.ObjectMapper` bean and unless `alexa.endpoint.enabled=false` (`AlexaControllerConfigurationProperties`, defaults path `/alexa`, enabled `true`). Its `@Post doPost(HttpHeaders, @Body String)`:

1. Reads the body as UTF-8 bytes and parses a `RequestEnvelope` with the `ObjectMapper`.
2. Calls `RequestEnvelopeVerificationService.verify(headers, bytes, envelope)`.
3. Calls `RequestEnvelopeService.process(envelope)` and returns `200` with the `ResponseEnvelope`, or `400 Bad Request` if no skill answered or the body could not be parsed (an `IOException` is only logged).

`DefaultRequestEnvelopeService` holds all `Skill` beans sorted by `OrderUtil.COMPARATOR` and returns the first non-null `skill.invoke(envelope)`. Each skill was built with its own skill id (`withSkillId`); how the ASK SDK uses it to decline foreign requests is SDK behaviour, not shown in this repository.

### Verification

`DefaultRequestEnvelopeVerificationService` wraps the request in `HttpServerAlexaHttpRequest` (reads headers `Signature` and `SignatureCertChainUrl`) and runs every `SkillServletVerifier` bean in turn. Two are shipped:

| Verifier | Active when | Rule |
|---|---|---|
| `SkillRequestSignatureVerifier` | `alexa.verifiers.signature` is not `false` and system property `com.amazon.ask.servlet.disableRequestSignatureCheck` is not `true` | Missing header gives `SecurityException`. The cert URL must be `https`, host `s3.amazonaws.com`, path prefix `/echo.api/`, default port. The certificate (cached in a static `ConcurrentHashMap` by URL until expiry) is fetched with up to 5 retries 500 ms apart, validated against the JVM default trust store, must list `echo-api.amazon.com` as a SAN, and must verify the body with `SHA1withRSA`. |
| `SkillRequestTimestampVerifier` (built by `SkillRequestTimestampVerifierFactory`) | `alexa.verifiers.timestamp` is not `false` | `abs(now - request timestamp)` must be within the tolerance: default 30000 ms, overridable by system property `com.amazon.speech.speechlet.servlet.timestampTolerance`, maximum 3600000 ms. |

The disable switch is a JVM system property read by `RequestSignatureCheckSystemPropertyCondition`, intended for tests only (its constant's Javadoc says never in production).

### Error mapping

`SecurityExceptionHandler` maps `SecurityException` (verification failures) to `400` with a `JsonError`; `AskSdkExceptionHandler` maps `AskSdkException` to `500`.

## function-aws-alexa

`AlexaFunction` (`function-aws-alexa/src/main/java/io/micronaut/function/aws/alexa/AlexaFunction.java:44`) is a `RequestStreamHandler` and `ApplicationContextProvider`. Its constructor starts an `ApplicationContext` in environments `function`, `lambda` and `alexa` with eager init of configuration and singletons, injects itself, then collects all `AlexaSkill` beans sorted by `OrderUtil.COMPARATOR` into a `MicronautSkillStreamHandler` (a thin subclass of ASK `SkillStreamHandler` with single- and multi-skill constructors). `handleRequest` delegates to it; `close()` closes the context. It builds its own context with a local builder rather than `LambdaApplicationContextBuilder`, but with the same environments.

This module contains no signature or timestamp verification; those verifiers exist only in `aws-alexa-httpserver`.

Related: [Lambda functions](lambda-functions.md).
