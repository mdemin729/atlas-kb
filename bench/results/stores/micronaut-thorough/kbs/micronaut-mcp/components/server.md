---
title: Server module
summary: How micronaut-mcp-server-java-sdk exposes MCP primitives over stateless Streamable HTTP or stdio, including controllers, registries, transport security, error mapping and metrics.
order: 50
sources:
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpReactiveController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpStreamingPolicy.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpTransportSecurityFilter.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stdio/McpStdioApplication.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/observability/MicrometerMcpServerObserver.java
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf/server/TransportSecurityConfiguration.java
---

# Server module

Package root `io.micronaut.mcp.server` in `micronaut-mcp-server-java-sdk`. Almost all classes are `@Internal`; the public surface is the annotations, configuration interfaces (in `micronaut-mcp`), `McpRequestContext`/`McpNotificationEmitter` (`context/`), the `SearchTool` / `FetchTool` interfaces (`tools/`) and the error-mapper interfaces (`exceptions/`).

## Sub-packages

| Package | Role |
|---|---|
| `registry/` | `ToolRegistry`, `PromptRegistry`, `ResourceRegistry`, `ResourceTemplateRegistry`, `CompletionRegistry` (extend `AbstractMcpMethodRegistry`); argument binders per request type (`CallToolRequestArgumentBinder`, etc.); `McpExecutableMethodProcessor`. Registries build SDK specifications (sync/async, stateful/stateless) from annotated methods; tool input/output JSON Schemas are loaded via `JsonSchemaClassPathResourceLoader`. |
| `stateless/` | HTTP transport: `McpController` (sealed; `McpBlockingController`, `McpReactiveController`), `McpStatelessServerFactory` with `async/` and `sync/` factories, `McpStreamingPolicy`, `StreamingJsonRpcResponse`, `McpTransportSecurityFilter`. |
| `stdio/` | stdio transport: `StdioServerTransportProviderFactory`, `McpServerSyncFactory`/`McpServerAsyncFactory`, `McpStdioApplication`, `GracefulListingServerTransportProvider`. |
| `context/` | `McpRequestContext` (a primitive parameter that gives access to the request and lets it emit notifications), `HttpRequestMcpTransportContext`, `DefaultMcpTransportContextExtractor`. |
| `exceptions/` | Mappers from `ConstraintViolationException`, `ConversionErrorException`, serde errors, unsatisfied arguments and `McpError` to JSON-RPC errors. |
| `observability/` | `McpServerObserver`, `MicrometerMcpServerObserver`. |
| `tools/` | Optional `search` and `fetch` tools (`SearchTool`, `FetchTool` beans supplied by the app; factories adapt them) and `ClasspathPromptFactory`. |

## Startup

`McpServerBootstrap` (`@EventListener` on `StartupEvent`) looks up the SDK server bean for the configured transport/reactive mode, forcing creation of the server; on `ShutdownEvent` it closes it. With stdio and no embedded HTTP server, `McpStdioApplication` supplies an `EmbeddedApplication` (`@Requires(missingBeans = EmbeddedApplication.class)`) so the process stays alive reading stdin.

## HTTP request handling

`McpController.handle` (`McpController.java:105`):

1. Parses the body as a single JSON-RPC object; arrays (batches), wrong `jsonrpc`, non-string `method`, non-string/int `id` and non-structured `params` yield HTTP 400 with `id: null` and error code INVALID_REQUEST.
2. Extracts `McpTransportContext` from the HTTP request.
3. Requests (with `id`) go to `McpStatelessServerHandler.handleRequest`; notifications go to `handleNotification` and answer 202 Accepted.
4. `McpError` becomes a JSON-RPC error body; parse/invalid-request/method-not-found/invalid-params map to HTTP 400, everything else to 500. Non-`McpError` exceptions are logged and reported as a generic "Internal error".
5. If `McpStreamingPolicy.mayStream` is true, the response is a `StreamingJsonRpcResponse` that can carry notifications emitted via `McpNotificationEmitter` (stored as a request attribute).

`McpReactiveController` is active when `micronaut.mcp.server.reactive=true`; the blocking variant otherwise (hands work to the blocking executor). Both are mounted at `${micronaut.mcp.server.endpoint:/mcp}` and accept only `POST`.

## Transport security

`McpTransportSecurityFilter` (`@ServerFilter` matching all paths, applying only when the matched route belongs to an `McpController`) runs just before the security filter:

- Rejects multiple `Origin` headers or a non-allowed origin with 403; no `Origin` is always allowed.
- Allowed: entries of `micronaut.mcp.server.transport-security.allowed-origins` (`*` allows all; entries must be `scheme://host[:port]`, invalid entries fail startup with `ConfigurationException`) and, by default, http/https loopback origins (`allow-loopback-origins`).
- Rejects multiple or unsupported `MCP-Protocol-Version` with 400; supported versions come from the SDK transport.
- Disabled entirely by `micronaut.mcp.server.transport-security.enabled=false`.

## Observability

`MicrometerMcpServerObserver` records timer `mcp.server.operation.duration` with tags `mcp.method.name`, `mcp.primitive.name`, `error.type` (`none` on success), following OpenTelemetry MCP semantic conventions. Requires Micrometer on the classpath and a `MeterRegistry` bean; toggled by `micronaut.mcp.server.metrics.enabled` (default true).

## Configuration

See [Interfaces](../interfaces.md) for the property table.
