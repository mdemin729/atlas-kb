---
title: POJA runtime (http-poja-*)
summary: Serving Micronaut HTTP from a plain Java process over stdin/stdout or an inherited socket (inetd style), parsed with Apache HttpCore 5; connection loop, limits, configuration and test support.
order: 60
sources:
  - http-poja-common/build.gradle
  - http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java
  - http-poja-common/src/main/java/io/micronaut/http/poja/package-info.java
  - http-poja-apache/build.gradle
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheServerlessApplication.java
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheServletConfiguration.java
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheRuntimeConfiguration.java
  - http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheExecutorServiceFactory.java
  - http-poja-test/src/main/java/io/micronaut/http/poja/test/TestingServerlessEmbeddedApplication.java
  - test-sample-poja/README.md
---

# POJA runtime (http-poja-*)

POJA ("Plain Old Java Application") lets a Micronaut application answer HTTP/1.1 **without any server library listening on a port**. The process reads a connection from `System.inheritedChannel()` (as provided by inetd / a Unix super server or systemd socket activation) or from `System.in`/`System.out`, serves requests on it, and exits when the connection ends. It reuses `ServletHttpHandler` from [servlet-core](servlet-core.md), so routing, filters and body handling are the same as on the servlet runtimes. It does **not** depend on `servlet-engine` or the Servlet API.

## Modules

| Module | Artifact | Contents |
|---|---|---|
| `http-poja-common` | `micronaut-http-poja-common` | `PojaHttpServerlessApplication` (an `EmbeddedApplication`), `PojaHttpRequest`/`PojaHttpResponse` bases, `PojaBinderRegistry` (`@Replaces(DefaultRequestBinderRegistry)`), `PojaBodyBinder`, `NoPojaRequestException`, utilities (`LimitingInputStream`, `MultiValueHeaders`, `QueryStringDecoder`). |
| `http-poja-apache` | `micronaut-http-poja-apache` | `ApacheServerlessApplication`, `ApacheServletHttpRequest`/`ApacheServletHttpResponse`, `ApacheResponseContext`, `ApacheRequestBodyInputStream`, configuration records, `ApacheExecutorServiceFactory`. Depends on `org.apache.httpcomponents.core5:httpcore5`. |
| `http-poja-test` | `micronaut-http-poja-test` | `TestingServerlessEmbeddedApplication`: in the `test` environment it `@Replaces(EmbeddedApplication)`, binds a `ServerSocket` on a random port and feeds each accepted socket to the POJA application, so tests can use a normal HTTP client. |

## Lifecycle

`PojaHttpServerlessApplication.start()` (`http-poja-common/src/main/java/io/micronaut/http/poja/PojaHttpServerlessApplication.java:105`):

1. If `useInheritedChannel()` (config `poja.apache.use-inherited-channel`, default `true`) and `System.inheritedChannel()` returns a channel, streams are taken from it (the socket's own input stream for blocking `SocketChannel`s, because `Channels.newInputStream` reports nothing available on some JDKs).
2. Otherwise `System.in` / `System.out` are used.
3. An anonymous `ServletHttpHandler` is created (its `createExchange` throws; POJA builds exchanges itself) and `runIndefinitely` serves the connection.
4. A `NoPojaRequestException` (end of input before a request) stops the application.

`ApacheServerlessApplication.serve` loops `handleRequest` while the connection is keep-alive, using one `SessionInputBufferImpl` per connection so pipelined requests are not lost.

### Per-request handling

```mermaid
stateDiagram-v2
    [*] --> Parse
    Parse --> Reject400: framing or parse error
    Parse --> Service: request parsed
    Service --> Commit: handler returned
    Service --> Failed: exception
    Commit --> DiscardBody: keep-alive
    Commit --> Close: Connection close
    DiscardBody --> Parse: body drained within discard-timeout
    DiscardBody --> Close: timeout or cannot drain
    Failed --> Abort: response already committed
    Failed --> Reject500: not committed
    Reject400 --> Close
    Reject500 --> Close
    Abort --> Close
    Close --> [*]
```

Key behaviours (`http-poja-apache/src/main/java/io/micronaut/http/poja/apache/ApacheServerlessApplication.java`):

- An unparsable request is answered (`ApacheServletBadRequestException` status, or `400`) with `Connection: close`, because where the next request starts is unknown.
- The response is fully sent before reading the rest of an unread body, since a client may wait for it before sending the rest of the body.
- An unread body is drained with a watchdog thread (`poja-discard-timeout`) that closes the input after `discard-timeout`; on `System.in` the timeout cannot be enforced, so the connection is closed instead.
- Before closing, up to 64 KiB already received is discarded without blocking so the socket close does not reset the connection and lose the response.
- Client disconnects (`SocketException`, `ClosedChannelException`, "Broken pipe", "Connection reset") are logged at debug level, other failures at error level.
- `micronaut.server.max-request-size` bounds the body.

### Threading

`ApacheExecutorServiceFactory` replaces the `blocking` executor with a `CurrentThreadExecutorService` unless `micronaut.executors.blocking.type` is configured, keeping all work on the single request thread. The factory and the runtime are active unless `poja.apache.enabled=false` (`http-poja-common` and `http-poja-apache` package-level `@Requires`).

## Configuration

| Property | Default | Meaning |
|---|---|---|
| `poja.apache.enabled` | `true` | Enables the runtime |
| `poja.apache.input-buffer-size` | `8192` | Parser buffer size in bytes |
| `poja.apache.output-buffer-size` | `8192` | Response buffer size |
| `poja.apache.use-inherited-channel` | `true` | Use `System.inheritedChannel()` when present, otherwise stdin/stdout |
| `poja.apache.max-line-length` | `8192` | Max request line, header line and chunk-size line; longer → `400` |
| `poja.apache.max-header-count` | `100` | Max headers and trailers |
| `poja.apache.discard-timeout` | `10s` | Wait for an unread body before closing the connection |

## Sample

`test-sample-poja` is a runnable sample: `gradle :micronaut-test-sample-poja:run --console=plain`, then type a raw request (`GET / HTTP/1.1`, `Host: h`, blank line) or redirect `test-sample-poja/test-request.txt` to stdin (`test-sample-poja/README.md`).
