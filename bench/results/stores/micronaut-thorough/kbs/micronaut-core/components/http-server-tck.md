---
title: HTTP server TCK (http-server-tck and http-tck)
summary: The shared server test kit: how scenarios run against a ServerUnderTest, what the tests cover, which suites run them (Netty, JDK, HTTP/2) and the seeded fuzz suite with known failures.
order: 44
sources:
  - http-server-tck
  - http-tck
  - test-suite-http-server-tck-netty
  - test-suite-http-server-tck-jdk
  - test-suite-http2-server-tck-netty
---

# HTTP server TCK (`http-server-tck`, `http-tck`)

The Technology Compatibility Kit is a library of JUnit 5 tests that define what any Micronaut HTTP server must do. `http-server-tck` (package `io.micronaut.http.server.tck.tests`) holds the tests; `http-tck` (package `io.micronaut.http.tck`) holds the scaffolding. The tests are *not* run in the TCK module: runner modules (`test-suite-*`) put a server implementation on the class path and select the test package. This keeps the Netty server, other servers (the `ServerUnderTest` javadoc names AWS Lambda handlers as an example) and the JDK-client variants behaviourally aligned. The behaviour under test is implemented in [HTTP server](http-server.md) and [HTTP stack](http-stack.md).

## Scaffolding (`http-tck`)

| Type | Role |
|---|---|
| `ServerUnderTest` | A running server plus a client: `exchange(request, bodyType, errorType)`, `getApplicationContext()`, optional `getPort()`; `Closeable` |
| `ServerUnderTestProvider` | Creates a server for `(specName, configuration)`; found by `ServerUnderTestProviderUtils.getServerUnderTestProvider()` through service loading |
| `EmbeddedServerUnderTest(Provider)`, `EmbeddedHttp2ServerUnderTestProvider` | Provider for an embedded Micronaut server; the HTTP/2 variant for the HTTP/2 suite |
| `TestScenario` | `asserts(specName, [configuration,] request, (server, request) -> ...)` starts a server, builds the request, runs the assertion, closes the server |
| `HttpResponseAssertion`, `BodyAssertion`, `AssertionUtils` | Expected status, headers and body; `assertDoesNotThrow` and `assertThrows` (error responses surface as `HttpClientResponseException`) |

A test class declares its own controllers and filters as static nested classes guarded by `@Requires(property = "spec.name", value = SPEC_NAME)`; `TestScenario` passes `spec.name` to the server, so only that test's beans are active ("used to avoid bean pollution"). Example: `HelloWorldTest` defines a `/hello/world` controller and asserts status, body and `Content-Type`.

## Test areas (`http-server-tck/.../tests`)

| Package | Covers |
|---|---|
| top level | body, headers, cookies, status, content length, errors (`ErrorHandler*`, `ErrorNotFound*`), `ExplicitHeadRouteTest`, expressions, filters, `FluxTest`/`StreamTest`, `MaxRequestSizeTest`, `RemoteAddressTest`, `RequestTerminatedEventTest`, `ServerSentEventsTest`, `UnconsumedStreamingBodyTest`, `VersionTest`, `LoopbackHostCheckTest` |
| `binding`, `body`, `bodywritable`, `codec`, `textplain`, `mediatype` | Argument binding (path variables, query objects, `LocalDateTime`), `AsyncRequestBody`, `Writable` HTML, JSON codec additional types, text/plain conversions |
| `cors` | `CorsOriginCheckTest`, `CrossOriginTest`, `CrossOriginPolicyTest`, simple-request and static-resource cases, `CorsDisabledByDefaultTest` |
| `filter` (+ `options`) | Request/response filters in all signatures (`ExecutionFlow`, `CompletionStage`, wrappers, mutated body or URI, cleared body), pre-matching filters, `OptionsFilterTest`, cache control |
| `forms` | URL-encoded and multipart forms, uploads and their arrival order, a binding deadlock regression |
| `routing` | The code-declared route DSL (`HandlerRoute*Test`: groups, locators, async locators, body conditions and elements, ports, SSE, errors, concurrency, docs parity), route ordering and specificity, static resource routes, WebSocket routing, propagated context parity |
| `exceptions`, `hateoas`, `constraintshandler`, `endpoints.health`, `jsonview`, `staticresources`, `websocket`, `raw` | Default error pages, `JsonError`/`VndError` serialization, validation constraint handling, the health endpoint result, Jackson views, static resource cache and pre-compressed resources, WebSocket servers, raw proxy/upgrade/trailer relays |
| `fuzz` | `HttpServerFuzzTest`, see below |

`LoopbackHostCheckTest` shows how optional behaviour is gated: it calls a `/listener` probe that reports whether the server exposes `ServerHttpRequest.getListenerAddress()` and uses `Assumptions` to skip the refusal assertions for servers that do not; for servers that do, a rebound `Host` on a `127.0.0.1` bind must give `421` with `Cache-Control: no-store` and must not reach the filters, `localhost`, `app.localhost`, `127.0.0.1` and `[::1]` must be answered, extra names come from `allowed-hosts-on-loopback`, and a wildcard bind or `loopback-host-check=false` answers anything.

## Runner modules

| Module | Selects |
|---|---|
| `test-suite-http-server-tck-netty` | `NettyHttpServerTestSuite`: `@Suite @SelectPackages("io.micronaut.http.server.tck.tests")`, excluding `staticresources.StaticResourceTest` ("fails on native"); registers `EmbeddedServerUnderTestProvider` in `META-INF/services/io.micronaut.http.tck.ServerUnderTestProvider`; carries the fuzz known-failure file |
| `test-suite-http-server-tck-jdk` | Built from `http-server-netty` plus `http-client-jdk` as the test dependencies (the suite class itself was not read); sets `jdk.httpclient.allowRestrictedHeaders=Host,Connection,Content-Length` because the TCK sets those headers |
| `test-suite-http2-server-tck-netty` | HTTP/2 variant (its contents were not read) |
| `test-suite-http-client-tck-netty`, `-jdk` | The client TCK (`http-client-tck`; not read in detail) |

`http-server-tck/build.gradle.kts` makes `http-tck`, `http-server`, `http-client-core`, JUnit and Reactor `api` dependencies, uses the `inject-java`, `http-validation` and `graal` annotation processors, disables binary-compatibility checks and enables JUnit extension auto-detection.

## Fuzz suite

`HttpServerFuzzTest` (`@Tag("fuzz")`, `@TestInstance(PER_CLASS)`, since 5.3.0) is a seeded, property-style suite that sends raw HTTP (`RawHttp`, with TLS when the server is HTTPS) against the `FuzzApp` controllers and `ExtraCases`. It starts one server with `max-request-size` 16 MB, `max-request-buffer-size` 4 MB and a 16 MB multipart file limit, and names every generated case so a failure can be reproduced.

| System property | Effect |
|---|---|
| `fuzz.seed` | Seed (default `20260510`); the seed is printed at the start |
| `fuzz.only` | Regex; run only matching case names |
| `fuzz.full` | Add slow cases: every keep-alive pair, the largest async body copies, a slow reader of a 20 MB response |
| `fuzz.runKnown` | Also run cases declared as known failures |
| `fuzz.knownFailures` | An extra known-failures file |

Known failures are declared by the *server suite*, not the TCK: every classpath resource `META-INF/micronaut-tck-fuzz-known-failures.txt` is read, one entry per line `[engine[,engine]:]regex => reason`, where the regex matches the start of the case name and `engine` is a lower-case fragment of the embedded server's class name; `#` starts a comment. The Netty suite currently lists one entry (`netty:filter-mutate-only clear`, a regression of micronaut-core issue 13950: a later filter's `@Nullable @Body` argument cannot be bound after an earlier filter cleared the body with `mutate().body(null)`). Results are written to `build/fuzz-results.txt`.

## Adding a test

1. Add a class under `http-server-tck/.../tests/<area>` with a unique `SPEC_NAME`, nested controllers/filters annotated `@Requires(property = "spec.name", ...)`, and `TestScenario.asserts(...)`.
2. Gate behaviour that only some servers have with `Assumptions`.
3. Run it through every runner module; a runner that cannot support a test excludes it by class-name pattern, as the Netty suite does for `StaticResourceTest`.
