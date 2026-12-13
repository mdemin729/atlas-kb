---
title: Cross-cutting conventions
summary: Conventions shared by all seven Micronaut parts - compile-time processing, classpath-driven activation with @Requires, optional compileOnly dependencies, GraalVM, naming, build tooling and security-related shared concerns.
order: 50
sources:
  - micronaut-core/architecture.md
  - micronaut-servlet/architecture.md
  - micronaut-reactor/architecture.md
  - micronaut-serialization/architecture.md
  - micronaut-validation/architecture.md
  - micronaut-session/architecture.md
  - micronaut-security/architecture.md
  - micronaut-security/interfaces.md
---

# Cross-cutting conventions

## Compile-time over runtime

Every part follows the core design: infrastructure is computed at compile time and no reflection is used at run time. [core](../micronaut-core/architecture.md) generates bean definitions and proxies; [serialization](../micronaut-serialization/architecture.md) generates serdes; [validation](../micronaut-validation/architecture.md) marks `RequiresValidation` and builds introspection indexes; [security](../micronaut-security/architecture.md) maps Jakarta security annotations and has `security-aot` for build-time JWKS and OIDC metadata. Core enforces this with a `noReflection { allowIn(...) }` block per module; security configures `noReflection` too. Whether the other parts do the same is not determined from the sources read.

## Activation by classpath and property

Adding a jar enables a feature through `@Requires`:

| Part | Switch | Example |
|---|---|---|
| `micronaut-servlet` | `@Requires(property = ...enabled, defaultValue = "true")` in each runtime `package-info.java` | Putting `micronaut-http-server-jetty` on the classpath enables Jetty |
| `micronaut-validation` | package-level `@Requires` on `micronaut.validator.enabled`; `DefaultValidatorFactory` is `@Requires(missingBeans = ValidatorFactory.class)` | Another provider can replace it |
| `micronaut-session` | `@Requires(classes = ...)`; `micronaut.session.http.cookie` / `.header` | `InMemorySessionStore` is `@Primary` |
| `micronaut-security` | `@Requires(classes|beans|property)` | `security-jwt`, `security-oauth2` and others become active when present |
| `micronaut-reactor` | `@Requires(classes=...)`; the Micrometer propagation bean `@Replaces` the scheduler-hook one | |

## Optional dependencies are `compileOnly`

Core makes Jackson, WebSocket and HTTP/3 `compileOnly`. Session keeps `micronaut-http-server`, `-netty` and `micronaut-websocket` `compileOnly`; validation and security do the same for `micronaut-http-server`; servlet keeps WebSocket implementations `compileOnly` so the container supplies them. Consequence for integrators: the server module is always provided by the application, not pulled in transitively by these libraries.

## GraalVM native image

All parts target GraalVM. Evidence: `micronaut-graal` processor in reactor, `test-suite-graal` in session and security, `graalvm-*` workflows in session, GraalVM native tests in servlet, `reflect-config.json` for LDAP in security. Core adds GraalPy support, and validation, reactor, session and security also have Python test suites or examples (see their `index.md` pages).

## Authentication and authorization

Authentication is owned by `micronaut-security` and enforced by one filter, `SecurityFilter`. It sits on the HTTP server contract of core and, via the router, works behind both the Netty server and (inferred) the servlet runtimes. Session-based authentication goes through `security-session` into `micronaut-session`. Token validation uses Nimbus JOSE in `security-jwt`. Secrets (`client-secret`, JWT `secret`) are supplied by the host application's configuration. Core's management endpoints are a separate surface; security has a sensitive-endpoint rule for them ([security › Index](../micronaut-security/index.md)).

## Configuration

All parts use Micronaut `@ConfigurationProperties` prefixes under `micronaut.*` (see [Integration](integration.md) for the table). Servlet reads core's `micronaut.server.*` and `micronaut.lifecycle.graceful-shutdown.enabled`.

## Observability and operations

Core owns the management endpoints (`health`, `info`, `env`, `beans`, `routes`, `loggers`, ...) and discovery. Serialization provides serdes for `HealthStatus` using `micronaut-management` (`compileOnly`). Servlet publishes `HttpRequestReceivedEvent`/`HttpRequestTerminatedEvent` and supports a Jetty access log; session adds an access-log token `%u` for Netty. Tracing: reactor has Micronaut Tracing Brave as `compileOnly` but its use was not checked. Metrics collection is not described in the sources.

## Build and release

| Convention | Evidence |
|---|---|
| Gradle multi-project, Micronaut build plugins, `buildSrc` convention plugins named `io.micronaut.build.internal.<repo>-*` | every `architecture.md` |
| `useStandardizedProjectNames = true`: directory `http-server-netty` becomes artifact `micronaut-http-server-netty` | core, servlet, reactor, validation, security |
| One BOM per repo (`micronaut-core-bom`, `micronaut-servlet-bom`, ...) | each `interfaces.md` |
| Asciidoc user guide in `src/main/docs/guide` | each architecture page |
| TCK-style conformance suites: HTTP TCK across Netty and servlet runtimes, Jakarta Validation TCK, serde TCK against Jackson Databind, security password TCK | [servlet](../micronaut-servlet/architecture.md), [validation](../micronaut-validation/architecture.md), [serialization](../micronaut-serialization/architecture.md), [security](../micronaut-security/components/optional-modules.md) |
| Java 25 in CI (core, serialization, security) | core, serialization, security indexes |
| Contributor guidance in `.agents/`, `.clinerules/`, `AGENTS.md` (not product) | core, servlet, security, serialization |

Release cadence and cross-repository version compatibility (for example which `micronaut-core` version each part needs) are not determined from the sources read.
