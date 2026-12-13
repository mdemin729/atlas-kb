---
title: MCP clients (Java SDK and LangChain4j)
summary: How micronaut-mcp-client-java-sdk and micronaut-mcp-client-langchain4j create per-connection MCP client beans, transports, headers propagation, tool catalogs and health checks.
order: 40
sources:
  - micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk
  - micronaut-mcp-client-langchain4j/src/main/java/io/micronaut/mcp/client/langchain4j
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client
  - micronaut-mcp/src/main/java/io/micronaut/mcp/client/http
---

# MCP clients (Java SDK and LangChain4j)

Two alternative client modules share one configuration model from `micronaut-mcp` (`io.micronaut.mcp.conf.client`). An application picks one module — the MCP Java SDK client or the LangChain4j client — and declares connections:

```yaml
micronaut:
  mcp:
    client:
      http:
        weather:              # connection name = bean qualifier
          url: https://example.org/mcp
          propagate-authorization: true
      stdio:
        files:
          command: [npx, -y, some-mcp-server]
```

(Illustrative; key names come from `McpClientHtttpConfigurationProperties` and `McpClientStdioConfigurationProperties`.)

## Shared configuration (`micronaut-mcp`)

| Type | Purpose |
|---|---|
| `McpClientConnectionConfiguration` | Common: `name`, `initialization-timeout`, `request-timeout`, `auto-health-check` (`AbstractMcpClientConnectionConfigurationProperties`) |
| `McpClientHttpConfiguration` (`@EachProperty("micronaut.mcp.client.http")`) | `url`, `timeout`, `headers`, `http-client` (`JDK` / `MICRONAUT`), `service-id`, `max-message-size` (16 MiB), `propagate-authorization`, `propagate-any-authorization-scheme`, `log-requests`, `log-responses` |
| `McpClientStdioConfiguration` (`@EachProperty("micronaut.mcp.client.stdio")`) | `command` (required, first element is the executable), `environment`, `log-events` |
| `McpClientHeadersProvider` | SPI computing per-request headers for HTTP connections; `supports(connection)` + `headers(connection)` |
| `AuthorizationPropagationHeadersProvider` | Built-in provider: copies the `Authorization` header of the current server request (`ServerRequestContext`) when `propagate-authorization` is set; bearer only unless `propagate-any-authorization-scheme` |
| `McpClientRequestHeaders` | Merges static `headers` with providers; `isDynamic(...)` tells whether headers can vary per request |
| `MicronautMcpHttpClients` | Builds a Micronaut `StreamingHttpClient` per connection when `http-client: MICRONAUT`; with `service-id` uses the `micronaut.http.services.<id>` client; otherwise disables redirects and uses the request timeout as read timeout (`micronaut-mcp/src/main/java/io/micronaut/mcp/client/http/MicronautMcpHttpClients.java:90`) |

The Javadoc of `AuthorizationPropagationHeadersProvider` warns that forwarding a token not issued for the MCP server conflicts with the MCP authorization specification; use it only with trusted servers sharing the token audience, or implement token exchange in a custom provider.

**Dynamic headers disable caching.** When a connection's headers can vary per caller, both modules stop caching the tool (and, for LangChain4j, resource and prompt) lists, because what a server lists may depend on the caller's credentials.

## Java SDK client (`micronaut-mcp-client-java-sdk`)

```mermaid
flowchart TD
    httpCfg["McpClientHttpConfiguration"]
    stdioCfg["McpClientStdioConfiguration"]
    jdkT["HttpClientStreamableHttpTransport"]
    mnT["MicronautStreamableHttpClientTransport"]
    stdioT["StdioClientTransport"]
    spec["McpClient.SyncSpec / AsyncSpec"]
    syncC["McpSyncClient (named)"]
    asyncC["McpAsyncClient (named)"]
    tools["McpClientTools<br/>per connection + primary"]
    httpCfg -->|"http-client JDK"| jdkT
    httpCfg -->|"http-client MICRONAUT"| mnT
    stdioCfg --> stdioT
    jdkT --> spec
    mnT --> spec
    stdioT --> spec
    spec --> syncC
    spec --> asyncC
    syncC --> tools
    asyncC --> tools
```

`McpClientFactory` (`micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java`):

- creates the transport per connection (JDK `HttpClientStreamableHttpTransport`, Micronaut-client transport via `MicronautHttpClientTransports`, or `StdioClientTransport`). A connection with `http-client: MICRONAUT` but no `micronaut-http-client` on the classpath fails with `IllegalStateException`.
- creates both a `McpClient.SyncSpec` and `AsyncSpec` per connection, but a connection is meant to use **one** client type: `McpConnectionClients.claim` enforces that, because each client opens its own session.
- registers the application's handler beans: `McpSamplingHandler`, `McpElicitationHandler` (these also set the client capabilities `sampling` / `elicitation`), `McpLoggingHandler`, `McpProgressHandler`, `McpListChangedListener`. Each handler receives the connection name. For the async client the handlers run on the blocking executor.
- initializes clients eagerly when created. On an event-loop thread initialization is moved to the blocking executor; if it fails later, the bean is destroyed and the claim released so the next lookup retries (`McpClientFactory.java:317`).
- computes headers per request: for sync clients through a transport context provider on the caller's thread, for async clients in an `asyncHttpRequestCustomizer` using the propagated Reactor context.
- Sync clients are closed with `closeGracefully`; async clients by `McpAsyncClientCloser`.

`McpClientTools` (since 2.2.0) is a framework-neutral tool catalog. `McpClientToolsFactory` creates one per connection (qualified by name) and a `@Primary` one that lists all connections in parallel on virtual threads, propagating the caller's context and skipping connections that fail (logged as a warning). `McpClientToolFilter` and `McpClientToolNameMapper` beans select and rename tools.

## LangChain4j client (`micronaut-mcp-client-langchain4j`)

| Bean | Factory | Notes |
|---|---|---|
| `McpTransport` per HTTP connection | `http/StreamableHttpMcpTransportFactory` | LangChain4j `StreamableHttpMcpTransport` (JDK) or `MicronautStreamableHttpMcpTransport` (`http-client: MICRONAUT`) |
| `McpTransport` per STDIO connection | `stdio/StdioMcpTransportFactory` | Also supports the deprecated `langchain4j.mcp.client.transport.stdio.commands` as connection `stdio` when `micronaut.mcp.client.transport=STDIO` (`LegacyMcpClientStdioConfiguration`) |
| `DefaultMcpClient.Builder` / `McpClient` per transport | `McpClientFactory` | Applies `key`, `autoHealthCheck`, timeouts (request timeout → tool execution, resources, prompts, ping), registers `McpClientListener` and `McpLogMessageHandler` beans; closes the transport if `build()` fails |
| `ConnectionMcpClient` per connection | `ToolProviderFactory` | Lazy wrapper that resolves the client when tools are requested, so unreachable servers are skipped instead of failing startup |
| `McpToolProvider` (primary + per connection) | `ToolProviderFactory` | Primary provider aggregates every connection plus any application-defined `McpClient` beans; applies `McpToolFilter` / `McpToolNameMapper`; connection names must be unique (`McpClientConnections.requireUniqueNames`) |
| `McpClientHealthIndicator` (`mcp`) | `health/` | Requires `micronaut-management`; pings all servers concurrently with `endpoints.health.mcp.timeout` (10s); any failure → DOWN |

The primary `McpToolProvider` is what a LangChain4j AI service uses to let a model call remote MCP tools.

## Choosing between the modules

| Need | Module |
|---|---|
| Call MCP tools from plain Java, handle sampling/elicitation/progress | `micronaut-mcp-client-java-sdk` |
| Give a LangChain4j AI service access to MCP tools; health indicator | `micronaut-mcp-client-langchain4j` |

Both modules can coexist with `micronaut-mcp-server-java-sdk` in the same application (tests in each client module start a server from `test-suite-moon`).
