---
title: HTTP POJA (stdin/stdout HTTP runtime)
summary: The http-poja-common, http-poja-apache and http-poja-test modules that serve HTTP over standard streams or an inherited socket, with strict framing and serial request handling.
order: 60
sources:
  - http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheServerlessApplication.java
  - http-poja-apache/build.gradle
  - src/main/docs/guide/httpPoja.adoc
---

# HTTP POJA

POJA lets a Micronaut app read HTTP requests from standard input and write responses to standard output, or use a socket inherited from `systemd`/`launchd`, so it can be launched on demand with minimal overhead (`src/main/docs/guide/httpPoja.adoc`). Requests are answered serially.

| Module | Artifact | Role |
|---|---|---|
| `http-poja-common` | `micronaut-http-poja-common` | `PojaHttpServerlessApplication<REQ,RES>` (`@Internal`, implements `EmbeddedApplication`), `PojaHttpRequest/Response`, `PojaBinderRegistry`, `PojaBodyBinder`, utilities (`QueryStringDecoder`, `LimitingInputStream`, `MultiValueHeaders`) |
| `http-poja-apache` | `micronaut-http-poja-apache` | `ApacheServerlessApplication` using Apache HttpComponents Core 5 (`org.apache.hc.core5`) to parse HTTP/1; `ApacheServletHttpRequest/Response`; config `poja.apache.*` |
| `http-poja-test` | `micronaut-http-poja-test` | `TestingServerlessEmbeddedApplication` for tests |

## Behaviour

- `PojaHttpServerlessApplication.start()` uses `System.inheritedChannel()` when `useInheritedChannel()` is true, otherwise `System.in`/`System.out`. `start(InputStream, OutputStream)` runs `runIndefinitely` with an anonymous `ServletHttpHandler` whose `createExchange` is unsupported (POJA subclasses handle exchanges differently). `NoPojaRequestException` (no more input) stops the application.
- Strict framing: both `Content-Length` and `Transfer-Encoding`, non-`chunked` encodings, or an invalid length → `400` and connection close. Unread bodies are discarded within `poja.apache.discard-timeout` (on stdin the connection is closed instead). Limits: `micronaut.server.max-request-size`, `poja.apache.max-line-length`, `poja.apache.max-header-count`.
- Disable with `poja.apache.enabled: false`. Blocking work stays on the request thread unless `micronaut.executors.blocking.*` is configured.
- Not supported (per `parity.adoc`): multipart, compression, HTTP/2, TLS, virtual threads, graceful shutdown, access log, `max-request-size`→413 handling.

`test-sample-poja` and `test-suite-http-server-tck-poja-apache` exercise it.
