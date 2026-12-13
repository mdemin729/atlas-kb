---
title: Alexa skills support
summary: aws-alexa (skill builders, SSML, locale resolution), aws-alexa-httpserver (POST /alexa controller with signature verification) and function-aws-alexa (Lambda entry point).
order: 50
sources:
  - aws-alexa-httpserver/src/main/java/io/micronaut/aws/alexa/httpserver/controllers/SkillController.java
  - function-aws-alexa/src/main/java/io/micronaut/function/aws/alexa/AlexaFunction.java
  - aws-alexa/src/main/java/io/micronaut/aws/alexa/conf/AlexaSkillConfigurationProperties.java
---

# Alexa skills support

Built on the Alexa Skills Kit SDK (`com.amazon.ask.*`).

- **`aws-alexa`**: `builders` (`AlexaSkillBuilder`, `SkillBuilderProvider`, `StandardSkillFactory` create `AlexaSkill` beans from handlers and `alexa.*` config in `AlexaSkillConfigurationProperties`, prefix `alexa`), `locale` (`HandlerInputLocaleResolver` chain), `ssml` (typed SSML builder `Ssml` and enums), `flashbriefing` (`FlashBriefingItem`), `conf.AlexaEnvironment` (the `alexa` environment name).
- **`aws-alexa-httpserver`**: run a skill as a web service. `SkillController` is a `@Controller("${alexa.endpoint.path:/alexa}")`-style controller (configured via `AlexaControllerConfigurationProperties`, default path `/alexa`, disabled when `...enabled=false`, requires an `ObjectMapper` bean) with a `@Post` that parses the `RequestEnvelope`, verifies it through `RequestEnvelopeVerificationService` and returns a `ResponseEnvelope`. Verification (`verifiers.SkillRequestSignatureVerifier`, `SkillRequestTimestampVerifier`) follows Alexa's rules (certificate chain URL must have path prefix `/echo.api/`); it can be disabled by a system property condition (`RequestSignatureCheckSystemPropertyCondition`). `AskSdkExceptionHandler` and `SecurityExceptionHandler` map errors to HTTP. The class is adapted from the Alexa SDK `SkillServlet`.
- **`function-aws-alexa`**: `AlexaFunction` is a `RequestStreamHandler` that builds an application context in environments `function`, `lambda`, `alexa` with eager init, collects all `AlexaSkill` beans ordered by `OrderUtil.COMPARATOR`, and delegates to `MicronautSkillStreamHandler`.

Related: [Lambda functions](lambda-functions.md).
