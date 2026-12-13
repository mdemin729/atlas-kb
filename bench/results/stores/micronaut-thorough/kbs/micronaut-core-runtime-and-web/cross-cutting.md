---
title: Cross-cutting conventions
summary: Conventions shared across the Micronaut parts, covering classpath-driven activation, compile-time and no-reflection design, GraalVM, configuration prefixes, build tooling and where observability lives.
order: 60
sources:
  - micronaut-core/architecture.md
  - micronaut-servlet/architecture.md
  - micronaut-reactor/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
  - micronaut-session/architecture.md
  - micronaut-security/architecture.md
  - micronaut-servlet/interfaces.md
  - micronaut-serialization/interfaces.md
  - micronaut-validation/interfaces.md
---

# Cross-cutting conventions

## Compile-time computation, no reflection

Every part is built on the same bet as `micronaut-core`: infrastructure is computed at compile time. Core's processors build bean definitions and enforce a per-class `noReflection` check ([core › Architecture](../micronaut-core/architecture.md)). Serialization generates serdes with Sourcegen ([serialization › Architecture](../micronaut-serialization/architecture.md)). Validation marks constrained elements and uses `BeanIntrospection` ([validation › Architecture](../micronaut-validation/architecture.md)). Security configures `noReflection` and adds AOT generators ([security › Architecture](../micronaut-security/architecture.md)). The shared target is GraalVM native image. Session has `test-suite-graal`, and reactor uses the `micronaut-graal` processor.

## Activation by classpath and property

Optional features are `compileOnly` dependencies plus `@Requires(classes=...)`, `@Requires(beans=...)` or `@Requires(property=...)`, so adding a jar enables the feature:

| Part | Mechanism |
|---|---|
| micronaut-servlet | Runtime selected by classpath. Each runtime's `package-info.java` has `@Requires(property=...enabled, defaultValue="true")` |
| micronaut-validation | Disabled with `micronaut.validator.enabled=false`. `DefaultValidatorFactory` is `@Requires(missingBeans = ValidatorFactory.class)` |
| micronaut-session | Cookie and header strategies on unless `micronaut.session.http.cookie` or `.header` is `false` |
| micronaut-security | Modules activate on classpath. Endpoints need beans such as `LoginHandler` |
| micronaut-reactor | Micrometer and RxJava 3 integrations guarded by `@Requires(classes=...)`; beans `@Secondary` |

A consequence is that interactions between parts (for example session with the servlet server) depend on what is on the classpath, not on explicit wiring.

## Configuration prefixes

| Prefix | Part |
|---|---|
| `micronaut.server.*` (`max-request-size`, `ssl.*`, `http-version`), `micronaut.lifecycle.graceful-shutdown.enabled` | core, read by servlet |
| `micronaut.server.{jetty,tomcat,undertow,jdk}`, `micronaut.servlet.*`, `poja.apache` | servlet |
| `reactor.*` | reactor |
| `micronaut.serde.*`, `micronaut.serialization.*`, `.deserialization`, `.jackson`, `.cbor`, `.jsonb`, `.format.*` | serialization |
| `micronaut.validator.*` | validation |
| `micronaut.session.*`, `micronaut.session.http.*` | session |
| `micronaut.security.*` (token, endpoints, oauth2, ldap, csrf, session, reporting) | security |

Secrets (OAuth `client-secret`, JWT `secret`) are supplied by the host application ([security › Interfaces](../micronaut-security/interfaces.md)).

## Authentication and authorization

Enforcement is concentrated in `SecurityFilter` ([security › Architecture](../micronaut-security/architecture.md)). Other parts take no part in it, except that validation errors become HTTP 400 and sessions can carry the login. The servlet server runs Micronaut filters through core's `RouteExecutor`, so the filter applies to it. Whether `SecurityFilter` is verified against the servlet runtime is not documented.

## Observability and lifecycle

Core provides the management endpoints (`/health`, `/loggers`, `/threaddump` and so on; see [Integration](integration.md)). Session adds the access-log token `%u` through a Netty `LogElementBuilder`. Servlet's Jetty module can use a logback access log, and servlet supports graceful shutdown. The sources show no tracing or metrics beyond these. Reactor lists Micronaut Tracing Brave as `compileOnly`, with its use unverified.

## Build and release

All seven are Gradle builds with Micronaut convention plugins in `buildSrc` (`io.micronaut.build.internal.*`) and a BOM module each. Each has a separate version (see [Containers](containers.md)) and a TCK or test-suite layer. Core and servlet share the HTTP server TCK idea (`http-server-tck`), and servlet runs it against every runtime ([servlet › Architecture](../micronaut-servlet/architecture.md)). Core, serialization and security use Java 25 in CI. Test suites exist in Java, Groovy, Kotlin and Python for validation, session, reactor and security. Per-repository build details are in each `development.md`.
