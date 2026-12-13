---
title: Interfaces
summary: Everything crossing the repository boundary - published io.micronaut.mcp Maven artifacts, the POST /mcp endpoint, STDIO transport, config keys, metrics, and the SDK/LangChain4j libraries consumed.
order: 20
sources:
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
  - micronaut-mcp/build.gradle.kts
  - micronaut-mcp-server-java-sdk/build.gradle.kts
  - micronaut-mcp-client-java-sdk/build.gradle.kts
  - micronaut-mcp-client-langchain4j/build.gradle.kts
  - micronaut-mcp-java-sdk-json/build.gradle.kts
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/observability/MicrometerMcpServerObserver.java
provides:
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp"
    note: Shared server/client configuration and Micronaut HTTP client exchange
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-annotations"
    note: "@Tool, @Prompt, @Resource, @ResourceTemplate, completion annotations"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-java-sdk-json"
    note: McpJsonMapper and JsonSchemaValidator for the MCP Java SDK over Micronaut JSON
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-server-java-sdk"
    note: MCP server (HTTP or STDIO) for Micronaut applications
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-client-java-sdk"
    note: MCP Java SDK clients per configured connection
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-client-langchain4j"
    note: LangChain4j McpClient and McpToolProvider beans per connection
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-bom"
  - kind: http-endpoint
    name: "POST /mcp"
    note: MCP Streamable HTTP (stateless) endpoint; path configurable via micronaut.mcp.server.endpoint
  - kind: other
    name: "mcp.server.operation.duration"
    note: Micrometer timer of MCP server operations
consumes:
  - kind: package
    name: "io.modelcontextprotocol.sdk:mcp-core"
  - kind: package
    name: "dev.langchain4j:langchain4j-mcp"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-jackson"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-http-server"
  - kind: package
    name: "io.micronaut:micronaut-http-client-core"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut:micronaut-management"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validation"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-utils"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-annotations"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micrometer:micrometer-core"
  - kind: package
    name: "io.projectreactor:reactor-core"
  - kind: package
    name: "com.fasterxml.jackson:jackson-bom"
---

# Interfaces

Micronaut MCP is a library: what it "provides" is mostly Maven artifacts and the protocol surface it adds to the host application. What it "consumes" is the MCP Java SDK, LangChain4j and Micronaut modules, plus any MCP servers the user configures as client connections.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.mcp:micronaut-mcp` | Configuration interfaces (`McpServerConfiguration`, `McpClientHttpConfiguration`, ...), `McpClientHeadersProvider` SPI, `MicronautMcpHttpClients` | `settings.gradle`, `gradle.properties` (`projectGroup=io.micronaut.mcp`), `micronaut-mcp/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-annotations` | `io.micronaut.mcp.annotations.*` | `micronaut-mcp-annotations/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-java-sdk-json` | `io.micronaut.mcp.server.json.*`; re-exports `mcp-core` as `api`; binary compatibility checked after `2.2.0` | `micronaut-mcp-java-sdk-json/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-server-java-sdk` | `io.micronaut.mcp.server.*` public API: `McpRequestContext`, `McpErrorExceptionMapper`, `InputErrorMapper`, `McpServerObserver`, `FetchTool`, `SearchTool`, transport-context types in `io.micronaut.mcp.server.context` | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-client-java-sdk` | `io.micronaut.mcp.client.javasdk.*`: `McpClientTools`, `McpClientTool`, `McpClientToolFilter`, `McpClientToolNameMapper`, `McpSamplingHandler`, `McpElicitationHandler`, `McpLoggingHandler`, `McpProgressHandler`, `McpListChangedListener` | `micronaut-mcp-client-java-sdk/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-client-langchain4j` | `io.micronaut.mcp.client.langchain4j.*`: `McpToolFilter`, `McpToolNameMapper`, `McpClientConnectingException`; beans of LangChain4j `McpClient`, `McpToolProvider` | `micronaut-mcp-client-langchain4j/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-bom` | BOM of the above | `micronaut-mcp-bom/build.gradle.kts` |
| http-endpoint | `POST /mcp` | JSON-RPC 2.0 request or notification per call (no batches). Answers `application/json`, or `text/event-stream` when the primitive declares `McpRequestContext` and the client accepts both. Path from `micronaut.mcp.server.endpoint`. Active when `micronaut.mcp.server.transport=HTTP`. | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java:57`, `McpBlockingController.java:51`, `McpReactiveController.java:39` |
| other | STDIO MCP server | JSON-RPC over `System.in` / `System.out` when `micronaut.mcp.server.transport=STDIO`; runs as `McpStdioApplication` when no HTTP server is present | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stdio/StdioServerTransportProviderFactory.java:32`, `McpStdioApplication.java` |
| other | MCP methods served | Dispatched by the SDK server on top of the registries. The HTTP TCK covers `initialize`, `ping`, `tools/list`, `tools/call`, `prompts/list`, `prompts/get`, `resources/list`, `resources/read`; `completion/complete` and `resources/read` on templates are routed by `McpStreamingPolicy` | `test-suite-mcp-http-tck/src/main/java/io/modelcontextprotocol/server/http/tck/*Test.java`, `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpStreamingPolicy.java:82` |
| other | Metric `mcp.server.operation.duration` | Micrometer timer, tags `mcp.method.name`, `mcp.primitive.name`, `error.type` (`none` on success). Toggle: `micronaut.mcp.server.metrics.enabled` | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/observability/MicrometerMcpServerObserver.java:40` |
| other | Health indicator `mcp` | Contributes to the host's Micronaut health endpoint; pings each LangChain4j client connection. Config `endpoints.health.mcp.*` | `micronaut-mcp-client-langchain4j/src/main/java/io/micronaut/mcp/client/langchain4j/health/McpClientHealthIndicator.java:61` |
| other | Built-in tools `search`, `fetch` | Registered when the application provides a `SearchTool` / `FetchTool` bean | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/tools/fetch/FetchTool.java:29` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.modelcontextprotocol.sdk:mcp-core` | MCP Java SDK `2.2.0`: protocol, server and client implementations, transports | `gradle/libs.versions.toml:44`, `micronaut-mcp-java-sdk-json/build.gradle.kts` |
| package | `dev.langchain4j:langchain4j-mcp` | LangChain4j MCP client and transports (version from the `langchain4j-bom` of `micronaut-langchain4j`) | `micronaut-mcp-client-langchain4j/build.gradle.kts` |
| package | `com.fasterxml.jackson:jackson-bom` | Pinned to `2.23.0` for LangChain4j's Jackson 2 dependencies | `micronaut-mcp-client-langchain4j/build.gradle.kts:13` |
| package | `io.micronaut.serde:micronaut-serde-api` / `micronaut-serde-jackson` | JSON (de)serialization; `serde-jackson` is `runtimeOnly` in the Java SDK client | module build files |
| package | `io.micronaut:micronaut-json-core` | `JsonMapper`, `JsonNode` | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-server` | `compileOnly`; needed at run time for the HTTP transport | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-client-core` | `compileOnly`; the full `micronaut-http-client` is required when a connection sets `http-client: MICRONAUT` | `micronaut-mcp/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-reactive` | Reactive helpers in the Java SDK client | `micronaut-mcp-client-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-management` | `compileOnly`; enables the health indicator when present | `micronaut-mcp-client-langchain4j/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-*` | `validation`, `utils`, `annotations` at run time; `processor` at compile time for tool input/output schemas | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut.validation:micronaut-validation` | Bean validation of tool arguments | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micrometer:micrometer-core` | `compileOnly`; observer active when a `MeterRegistry` bean exists | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.projectreactor:reactor-core` | `Mono`/`Flux` used throughout (via `mn.reactor`) | `micronaut-mcp/build.gradle.kts` |
| service | Remote MCP servers | Any Streamable HTTP MCP server at `micronaut.mcp.client.http.<name>.url`; optional `service-id` refers to a `micronaut.http.services` entry | `micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client/McpClientHtttpConfigurationProperties.java` |
| cli | Local MCP server commands | Process started from `micronaut.mcp.client.stdio.<name>.command` (or deprecated `langchain4j.mcp.client.transport.stdio.commands`) | `micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java:147` |
| other | Incoming `Authorization` header | Forwarded to MCP servers when `propagate-authorization: true` (bearer only unless `propagate-any-authorization-scheme`) | `micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client/AuthorizationPropagationHeadersProvider.java` |

## Configuration keys

All keys are read through Micronaut configuration. Server:

| Key | Default | Meaning |
|---|---|---|
| `micronaut.mcp.server.enabled` | `true` | Disables the whole server package |
| `micronaut.mcp.server.transport` | — (must be set) | `HTTP` or `STDIO`; no server without it |
| `micronaut.mcp.server.reactive` | `false` | Use async SDK servers and the reactive controller |
| `micronaut.mcp.server.endpoint` | `/mcp` | HTTP route |
| `micronaut.mcp.server.info.*` | — | `name`, `version`, `title`, `description`, `website-url`, `icons`, `instructions` returned by `initialize` |
| `micronaut.mcp.server.tools.list-changed`, `.prompts.list-changed`, `.resources.list-changed`, `.resources.subscribe` | — | Capability flags (forced off for HTTP) |
| `micronaut.mcp.server.transport-security.enabled` | `true` | Origin and `MCP-Protocol-Version` validation |
| `micronaut.mcp.server.transport-security.allowed-origins` | empty | Extra allowed origins, or `*` |
| `micronaut.mcp.server.transport-security.allow-loopback-origins` | `true` | Allow `localhost`, `127.0.0.1`, `[::1]` origins |
| `micronaut.mcp.server.metrics.enabled` | `true` | Micrometer observer |
| `micronaut.mcp.classpath-prompts.<name>.*` | — | `name`, `title`, `description`, `path`, `arguments` of a prompt read from the classpath |

Client:

| Key | Meaning |
|---|---|
| `micronaut.mcp.client.enabled` | Toggle |
| `micronaut.mcp.client.http.<name>.url` | Server URL (required) |
| `...http.<name>.headers`, `.propagate-authorization`, `.propagate-any-authorization-scheme` | Request headers |
| `...http.<name>.http-client` | `JDK` (default) or `MICRONAUT` |
| `...http.<name>.service-id`, `.max-message-size` (16 MiB) | Micronaut HTTP client settings |
| `...http.<name>.timeout`, `.log-requests`, `.log-responses` | HTTP-level settings |
| `micronaut.mcp.client.stdio.<name>.command`, `.environment`, `.log-events` | STDIO server process |
| `...<name>.initialization-timeout`, `.request-timeout`, `.auto-health-check` (true) | Common to both transports |
| `endpoints.health.mcp.enabled` (true), `endpoints.health.mcp.timeout` (10s) | LangChain4j health indicator; an unreachable server makes the health endpoint answer 503 |
| `micronaut.mcp.client.transport`, `langchain4j.mcp.client.transport.stdio.commands` | Deprecated (2.2.0) |

No secrets are required by the library itself; credentials for remote MCP servers go in `headers` or come from the propagated `Authorization` header.
