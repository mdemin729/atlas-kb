---
title: Client modules
summary: The two MCP client integrations (MCP Java SDK and LangChain4j), the per-connection HTTP and stdio configuration, header and authorization propagation, and health checks.
order: 60
sources:
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client/McpClientHttpConfiguration.java
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client/McpClientStdioConfiguration.java
  - micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java
  - micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientToolsFactory.java
  - micronaut-mcp-client-langchain4j/src/main/java/io/micronaut/mcp/client/langchain4j/McpClientFactory.java
  - micronaut-mcp-client-langchain4j/src/main/java/io/micronaut/mcp/client/langchain4j/health/McpClientHealthIndicator.java
---

# Client modules

Two alternative modules let a Micronaut application call remote MCP servers. Both reuse the connection configuration in `micronaut-mcp` (`io.micronaut.mcp.conf.client`).

## Connection configuration (`micronaut-mcp`)

Connections are named entries, and each connection's transport is determined by where it is declared. `micronaut.mcp.client.transport` is deprecated (since 2.2.0) and has no effect (`McpClientConfiguration.java:30`).

| Prefix | Interface | Key settings |
|---|---|---|
| `micronaut.mcp.client.http.<name>` | `McpClientHttpConfiguration` | `url`, `timeout`, `log-requests`, `log-responses`, `headers`, `propagate-authorization`, `propagate-any-authorization-scheme`, `http-client` (`JDK` default or `MICRONAUT`), `service-id` (a `micronaut.http.services` entry; MICRONAUT only), `max-message-size` (default 16 MiB) |
| `micronaut.mcp.client.stdio.<name>` | `McpClientStdioConfiguration` | `command` (list), `environment`, `log-events` |

Common settings from `McpClientConnectionConfiguration` include name, `initialization-timeout`, `request-timeout` and `auto-health-check` (used by the LangChain4j factory).

`McpClientHeadersProvider` beans compute headers per request; `AuthorizationPropagationHeadersProvider` forwards the incoming `Authorization` header when `propagate-authorization` is on (off by default; the MCP authorization spec forbids token pass-through to servers with a different audience, per the Javadoc). When headers are dynamic, tool/resource/prompt lists are not cached.

## `micronaut-mcp-client-java-sdk`

- `McpClientFactory` creates, per connection, a `HttpClientStreamableHttpTransport` (JDK client) or the Micronaut-based `MicronautStreamableHttpClientTransport`, or a `StdioClientTransport`, and a sync or async SDK client (`McpSyncClient`/`McpAsyncClient`) — a connection gets one kind, not both. Clients are initialized on creation; on failure they are closed.
- Application handler beans are called by the client: `McpSamplingHandler`, `McpElicitationHandler`, `McpLoggingHandler`, `McpProgressHandler`, `McpListChangedListener`.
- `McpClientToolsFactory` exposes `McpClientTools` per connection plus a `@Primary` aggregate; `McpClientToolFilter` and `McpClientToolNameMapper` customise visible tools and names.

## `micronaut-mcp-client-langchain4j`

- Builds on `dev.langchain4j:langchain4j-mcp`. `McpClientFactory` makes a `DefaultMcpClient.Builder` per `McpTransport` bean (`@EachBean`) and a closeable `McpClient` singleton. `StreamableHttpMcpTransportFactory` and `StdioMcpTransportFactory` create transports; legacy `langchain4j.mcp.client.transport.stdio` properties are still read (`LegacyMcpClientStdioConfiguration`).
- `ToolProviderFactory`, `McpToolFilter`, `McpToolNameMapper` expose MCP tools to LangChain4j.
- `McpClientHealthIndicator` (indicator name `mcp`, needs `micronaut-management`) pings each connection concurrently and reports DOWN if any is unreachable; configured under `endpoints.health.mcp` (`McpClientHealthConfiguration`).
- Pins Jackson 2.x BOM to avoid vulnerable versions pulled in by LangChain4j (`build.gradle.kts`).
