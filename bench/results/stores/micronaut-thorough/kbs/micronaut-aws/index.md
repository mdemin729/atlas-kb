---
title: micronaut-aws overview
summary: Micronaut library collection integrating Micronaut with AWS: Lambda handlers and custom runtime, API Gateway/ALB proxy, SDK v2 clients, Secrets Manager and Parameter Store config, CloudWatch logging, Alexa.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - gradle.properties
---

# micronaut-aws overview

`micronaut-aws` (v5.1.1, group `io.micronaut.aws`) is a Gradle multi-project of independently published Micronaut modules that integrate applications with Amazon Web Services. It is a set of libraries, not a deployable service: applications add the modules they need.

It covers running Micronaut on AWS Lambda (request handlers, an API Gateway/ALB HTTP proxy that reuses Micronaut controllers, a custom runtime for GraalVM native images, a `@FunctionClient` Lambda invoker), AWS SDK v2 clients exposed as Micronaut beans with pluggable HTTP clients, configuration from Secrets Manager and SSM Parameter Store, Cloud Map service discovery, a CloudWatch Logs logback appender, serializers for Lambda event types, and Alexa skill support.

Main technologies: Java 25 in CI, Gradle with Micronaut build plugins, Micronaut Serde and Servlet, AWS SDK v2 (v1 legacy), `aws-lambda-java-events`, Alexa Skills Kit SDK; test suites also cover Groovy, Kotlin and GraalVM.

```mermaid
flowchart LR
    app["Micronaut app or Lambda function"] --> libs["micronaut-aws modules"]
    libs --> lambda["AWS Lambda Runtime API"]
    libs --> svc["AWS services via SDK v2"]
    gw["API Gateway / ALB / Alexa"] --> libs
```

## Pages

- [Architecture](architecture.md): context, module map, design decisions, directory layout.
- [Interfaces](interfaces.md): artifacts, endpoint and handlers provided; AWS services, packages and config consumed.
- [Lambda functions](components/lambda-functions.md): handler lifecycle and MDC/context hooks, servlet-based API Gateway v1/v2 and ALB proxy, Runtime API loop of the custom runtime, function clients.
- [AWS SDK and clients](components/aws-sdk-and-clients.md): credentials/region chains, `AwsClientFactory` template, HTTP client selection, `aws.services.*` endpoint overrides, CloudWatch appender.
- [Distributed configuration](components/distributed-configuration.md): Secrets Manager, Parameter Store, Cloud Map.
- [Alexa](components/alexa.md): per-skill handler wiring, locale resolvers, `POST /alexa` signature and timestamp verification, Lambda entry point.
- [Lambda events serde](components/lambda-events-serde.md): `@SerdeImport` classes and the `CustomPojoSerializer` SPI registration for Lambda event types.
- [Flows](flows.md): proxy request, custom runtime loop, configuration loading.
- [Development](development.md): build, test suites, CI, release.
