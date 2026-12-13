---
title: Architecture
summary: C4-style view of Micronaut MCP - the Gradle modules, how they depend on each other and on the MCP Java SDK and LangChain4j, and the design decisions behind transports and bean wiring.
order: 10
sources:
  - settings.gradle
  - gradle/libs.versions.toml
  - micronaut-mcp/build.gradle.kts
  - micronaut-mcp-server-java-sdk/build.gradle.kts
  - micronaut-mcp-client-java-sdk/build.gradle.kts
  - micronaut-mcp-client-langchain4j/build.gradle.kts
  - micronaut-mcp-java-sdk-json/build.gradle.kts
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/AbstractMcpServerFactory.java
---

# Architecture

Micronaut MCP is a **library**, not a deployable service. It is a set of Maven artifacts (group `io.micronaut.mcp`, see `gradle.properties`) that a Micronaut application adds to become an MCP (Model Context Protocol) server, an MCP client, or both. Everything runs inside the host application's Micronaut `ApplicationContext`.

## Context view

```mermaid
flowchart LR
    subgraph hostApp["Host Micronaut application"]
        lib["Micronaut MCP modules"]
        userBeans["Application beans<br/>@Tool / @Prompt / @Resource"]
    end
    aiHost["MCP host / AI client<br/>(IDE, Claude Desktop, agent)"]
    remoteServer["Remote MCP servers<br/>(Streamable HTTP)"]
    stdioServer["Local MCP server processes<br/>(STDIO)"]
    model["LLM via LangChain4j"]
    metrics["Micrometer registry"]
    aiHost -->|"JSON-RPC over POST /mcp or stdin/stdout"| lib
    lib -->|"invokes"| userBeans
    lib -->|"MCP client requests"| remoteServer
    lib -->|"spawns and talks over stdio"| stdioServer
    model -->|"calls tools through McpToolProvider"| lib
    lib -->|"mcp.server.operation.duration"| metrics
```

- **As a server**, the library exposes the application's annotated methods as MCP primitives (tools, prompts, resources, resource templates, completions) over either the Streamable HTTP transport (`POST /mcp`, stateless) or STDIO.
- **As a client**, it creates MCP clients for configured connections — either with the official MCP Java SDK (`micronaut-mcp-client-java-sdk`) or with LangChain4j (`micronaut-mcp-client-langchain4j`) — so the application, or a LangChain4j AI service, can call tools on other MCP servers.

The protocol implementation itself comes from the **MCP Java SDK** (`io.modelcontextprotocol.sdk:mcp-core`, version `2.2.0` in `gradle/libs.versions.toml`) and, for one client flavour, from **LangChain4j** (`dev.langchain4j:langchain4j-mcp`). Micronaut MCP is the glue: configuration, dependency injection, annotation processing, JSON via Micronaut Serde, HTTP routing, security, metrics.

## Module (container) view

```mermaid
flowchart TD
    annotations["micronaut-mcp-annotations<br/>@Tool, @Prompt, @Resource ..."]
    core["micronaut-mcp<br/>configuration, Micronaut HTTP client exchange"]
    json["micronaut-mcp-java-sdk-json<br/>McpJsonMapper over Micronaut Serde"]
    server["micronaut-mcp-server-java-sdk<br/>registries, controllers, stdio"]
    clientSdk["micronaut-mcp-client-java-sdk<br/>McpSyncClient / McpAsyncClient beans"]
    clientLc4j["micronaut-mcp-client-langchain4j<br/>McpClient / McpToolProvider beans"]
    bom["micronaut-mcp-bom"]
    sdk["io.modelcontextprotocol.sdk:mcp-core"]
    lc4j["dev.langchain4j:langchain4j-mcp"]
    server --> annotations
    server --> core
    server --> json
    clientSdk --> core
    clientSdk --> json
    clientLc4j --> core
    clientLc4j --> lc4j
    json --> sdk
```

| Module | Responsibility | Page |
|---|---|---|
| `micronaut-mcp-annotations` | Annotations users put on methods (`@Tool`, `@ToolArg`, `@Prompt`, `@PromptArg`, `@Resource`, `@ResourceTemplate`, `@PromptCompletion`, `@ResourceCompletion`, `@Icon`, `@Meta`, `@Audience`). No dependencies. | [Configuration, annotations and JSON](components/core-config-annotations-json.md) |
| `micronaut-mcp` | Shared configuration interfaces and `@ConfigurationProperties` for server (`micronaut.mcp.server.*`) and client (`micronaut.mcp.client.*`), classpath prompts, the `McpClientHeadersProvider` SPI, and `MicronautMcpHttpClients` (Micronaut HTTP client exchange used by both client modules). | [Configuration, annotations and JSON](components/core-config-annotations-json.md) |
| `micronaut-mcp-java-sdk-json` | Bridges the SDK's JSON abstraction to Micronaut: `MicronautMcpJsonMapper`, `MicronautJsonSchemaValidator`, serde imports of `McpSchema` types. Re-exports `mcp-core` as `api`. | [Configuration, annotations and JSON](components/core-config-annotations-json.md) |
| `micronaut-mcp-server-java-sdk` | The MCP server: method registries, server factories for 4 server flavours, HTTP controllers, transport-security filter, STDIO embedded application, request context, error mappers, Micrometer observer, built-in search/fetch tools and classpath prompts. | [MCP server](components/server.md) |
| `micronaut-mcp-client-java-sdk` | MCP clients built with the Java SDK for every configured connection, plus the framework-neutral `McpClientTools` API and handler SPIs (sampling, elicitation, logging, progress, list changes). | [MCP clients](components/clients.md) |
| `micronaut-mcp-client-langchain4j` | LangChain4j `McpClient` and `McpToolProvider` beans per connection, LangChain4j transports, and a health indicator. | [MCP clients](components/clients.md) |
| `micronaut-mcp-bom` | Bill of materials for the published artifacts. | [Development](development.md) |
| `test-suite-*` | Non-published test projects: HTTP TCK, GraalVM native tests, docs examples in Java/Kotlin/Groovy/Python, security, Jackson, sample "moon" app. | [Development](development.md) |

## Key design decisions

### One server flavour chosen from two properties

The SDK offers four server types. `McpServerBootstrap` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java:64`) picks exactly one on `StartupEvent`:

| `micronaut.mcp.server.transport` | `micronaut.mcp.server.reactive` | SDK server bean |
|---|---|---|
| `HTTP` | `false` (default) | `McpStatelessSyncServer` |
| `HTTP` | `true` | `McpStatelessAsyncServer` |
| `STDIO` | `false` | `McpSyncServer` |
| `STDIO` | `true` | `McpAsyncServer` |

The selection is enforced through package-level `@Requires` on `io.micronaut.mcp.server.stateless`, `.stateless.sync`, `.stateless.async`, `.stdio`, `.stdio.sync`, `.stdio.async` (`package-info.java` files). The server configuration bean `McpServerConfigurationProperties` itself `@Requires(property = "micronaut.mcp.server.transport")`, so **no server is created unless the transport property is set**, and the whole server package can be disabled with `micronaut.mcp.server.enabled=false`.

### HTTP is stateless

The HTTP transport uses the SDK's *stateless* server (`McpStatelessServerTransport`). There are no MCP sessions, so the endpoint answers only `POST`; `GET` and `DELETE` have no route. Consequences that the code deals with explicitly:

- `AbstractMcpServerFactory.buildMcpServerSpec` turns off `listChanged` and `subscribe` capabilities for stateless servers because they cannot push notifications outside a response (`AbstractMcpServerFactory.java:210`).
- `logging/setLevel` is answered with a `METHOD_NOT_FOUND` error by `McpController` because a level cannot be remembered between requests.
- `McpRequestContext.elicit` / `sample` throw `UnsupportedOperationException` on HTTP; only STDIO can send requests to the client.
- Notifications during a call (progress, log) are delivered by turning the response into an SSE stream when the client accepts it (see [Flows](flows.md)).

### Annotation-driven registration at compile time

`@Tool` and friends are meta-annotated with `@McpPrimitive`; Micronaut's `ExecutableMethodProcessor` (`McpExecutableMethodProcessor`) receives each annotated method at startup and adds it to the matching registry. Input JSON schemas are derived from method arguments or from `@JsonSchema`-annotated types generated at compile time by `micronaut-json-schema`, which avoids reflection and keeps GraalVM native images working.

### Primitives can also be plain beans

Each server factory concatenates SDK specification beans (e.g. `McpStatelessServerFeatures.SyncToolSpecification`) declared by the application with those generated from annotations (`AbstractMcpServerFactory.java:203`). This is how the built-in `FetchTool`/`SearchTool` and classpath prompts are contributed.

### Micronaut JSON instead of Jackson

`McpJsonFactory` provides a `McpJsonMapper` backed by Micronaut's `JsonMapper` (Serde by default). A `META-INF/services/io.modelcontextprotocol.json.McpJsonMapperSupplier` entry makes the SDK pick it up even outside DI. The LangChain4j module, which uses Jackson 2 internally, pins `com.fasterxml.jackson:jackson-bom` to avoid vulnerable versions.

### Clients are per connection, both transports at once

Since 2.2.0 every connection is declared under `micronaut.mcp.client.http.<name>` or `micronaut.mcp.client.stdio.<name>`; `micronaut.mcp.client.transport` is deprecated and ignored. Client beans are created with `@EachBean` per connection and qualified by the connection name.

## Directory layout

| Path | Contents |
|---|---|
| `micronaut-mcp*/src/main/java/io/micronaut/mcp/...` | Published module sources |
| `micronaut-mcp/src/main/java/io/micronaut/mcp/conf/server` | Server configuration (`micronaut.mcp.server.*`) |
| `micronaut-mcp/src/main/java/io/micronaut/mcp/conf/client` | Client configuration (`micronaut.mcp.client.*`) |
| `micronaut-mcp-server-java-sdk/.../server/registry` | Primitive registries and argument binders |
| `micronaut-mcp-server-java-sdk/.../server/stateless` | HTTP controllers, streaming, transport security, stateless factories |
| `micronaut-mcp-server-java-sdk/.../server/stdio` | STDIO transport, `McpStdioApplication`, stateful factories |
| `micronaut-mcp-server-java-sdk/.../server/tools` | Built-in fetch/search tools and classpath prompts |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.mcp-*` |
| `src/main/docs/guide/` | User guide sources (`toc.yml`) |
| `test-suite-*` | Integration, TCK, native and documentation test projects |
| `.github/workflows/` | CI, release, snapshot publishing |
