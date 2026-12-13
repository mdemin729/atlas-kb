---
title: Architecture
summary: Module layout of Micronaut MCP, how the server, client and shared modules depend on each other, and the design decisions (stateless HTTP, stdio, sync vs reactive) behind them.
order: 10
sources:
  - settings.gradle
  - micronaut-mcp-server-java-sdk/build.gradle.kts
  - micronaut-mcp-client-java-sdk/build.gradle.kts
  - micronaut-mcp-client-langchain4j/build.gradle.kts
  - micronaut-mcp-java-sdk-json/build.gradle.kts
  - micronaut-mcp/build.gradle.kts
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java
---

# Architecture

## Context

Micronaut MCP lets a Micronaut application act as a Model Context Protocol (MCP) **server** (exposing tools, prompts, resources, resource templates and completions) and/or as an MCP **client** (calling remote MCP servers). It is a library set, not a deployable service: the host application is the deployable unit.

```mermaid
flowchart LR
    llmClient["MCP clients<br/>(AI agents, MCP Inspector)"]
    app["Micronaut application<br/>using micronaut-mcp modules"]
    remote["Remote MCP servers"]
    sdk["io.modelcontextprotocol.sdk:mcp-core"]
    l4j["dev.langchain4j:langchain4j-mcp"]
    llmClient -->|"Streamable HTTP POST /mcp or stdio"| app
    app -->|"Streamable HTTP or stdio child process"| remote
    app --- sdk
    app --- l4j
```

## Modules

All modules are Gradle subprojects included in `settings.gradle`; the root project is `micronaut-mcp-parent`.

```mermaid
flowchart TD
    annotations["micronaut-mcp-annotations<br/>@Tool @Prompt @Resource ..."]
    core["micronaut-mcp<br/>config interfaces, client HTTP helpers"]
    json["micronaut-mcp-java-sdk-json<br/>McpJsonMapper + schema validator"]
    server["micronaut-mcp-server-java-sdk<br/>controller, registries, stdio, observability"]
    cjava["micronaut-mcp-client-java-sdk"]
    cl4j["micronaut-mcp-client-langchain4j"]
    bom["micronaut-mcp-bom"]
    server --> json
    server --> core
    server --> annotations
    cjava --> json
    cjava --> core
    cl4j --> core
```

| Module | Responsibility |
|---|---|
| `micronaut-mcp-annotations` | Annotations marking methods as MCP primitives (`Tool`, `ToolArg`, `Prompt`, `PromptArg`, `Resource`, `ResourceTemplate`, `PromptCompletion`, `ResourceCompletion`, `Meta`, `Icon`, `Audience`, plus the `McpPrimitive` meta-annotation and the `MetaEntries`/`Icons` containers); attributes, defaults and constraints are documented per annotation. See [Annotations](components/annotations.md). |
| `micronaut-mcp` | Transport-agnostic configuration contracts (`conf/server`, `conf/client`), `Transport` enum, `ClasspathPrompt`, and Micronaut HTTP client exchange helpers (`client/http`). |
| `micronaut-mcp-java-sdk-json` | Adapts the MCP Java SDK (`io.modelcontextprotocol.sdk:mcp-core`) to Micronaut Serde/JSON: `MicronautMcpJsonMapper`, `MicronautJsonSchemaValidator`. |
| `micronaut-mcp-server-java-sdk` | The server. See [Server](components/server.md). |
| `micronaut-mcp-client-java-sdk` | Client built on the MCP Java SDK. See [Clients](components/clients.md). |
| `micronaut-mcp-client-langchain4j` | Client built on LangChain4j's MCP client, with health indicator. See [Clients](components/clients.md). |
| `micronaut-mcp-bom` | Maven BOM (`binaryCompatibility.enabledAfter("1.0.0")`). |
| `test-suite-*` | Integration, GraalVM native, security, TCK and documentation-sample suites; not published. See [Development](development.md). |

The server module exposes `micronaut-mcp-java-sdk-json`, `micronaut-mcp` and `micronaut-mcp-annotations` as `api` dependencies, so a user depends on one artifact.

## Key design decisions

- **Server variant chosen by two properties.** `micronaut.mcp.server.transport` (`HTTP` default, or `STDIO`) and `micronaut.mcp.server.reactive` (default `false`) select one of four SDK server types: `McpSyncServer`, `McpAsyncServer` (stdio), `McpStatelessSyncServer`, `McpStatelessAsyncServer` (HTTP). `McpServerBootstrap` instantiates the matching bean at startup and closes it at shutdown (`McpServerBootstrap.java:64`).
- **HTTP is stateless.** The HTTP transport implements Streamable HTTP as a single POST endpoint (default `/mcp`, property `micronaut.mcp.server.endpoint`) over the SDK's stateless server; there is no session store. As a consequence `logging/setLevel` is answered with METHOD_NOT_FOUND over HTTP (`McpController.java:114`).
- **Native Micronaut controller instead of servlet transport.** `McpBlockingController` / `McpReactiveController` (sealed under `McpController`) are normal Micronaut `@Controller`s, so Micronaut filters, security, metrics and tracing apply.
- **Streaming only when useful.** `McpStreamingPolicy` turns the response into an event stream only if the client accepts JSON and event-stream and the target primitive declares an `McpRequestContext` (so it can emit notifications).
- **Build-time discovery.** Primitives are annotation-driven; `McpExecutableMethodProcessor` registers each annotated method into `ToolRegistry`, `PromptRegistry`, `ResourceRegistry`, `ResourceTemplateRegistry` or `CompletionRegistry`. JSON Schemas for tool input/output come from the `micronaut-json-schema` annotation processor, which keeps it GraalVM friendly.
- **Transport security by default.** `McpTransportSecurityFilter` validates `Origin` and `MCP-Protocol-Version` (DNS-rebinding protection) before authentication.
- **Per-connection clients.** Client connections are declared under `micronaut.mcp.client.http.<name>` / `micronaut.mcp.client.stdio.<name>` (`@EachProperty`); factories use `@EachBean` to create one client per connection.
- **Binary compatibility.** `micronaut-mcp-java-sdk-json` enables binary compatibility checks only after 2.2.0 (its `build.gradle.kts`); accepted breaks are in `config/accepted-api-changes.json`.

## Directory layout

| Path | Contents |
|---|---|
| `micronaut-mcp*/` | Published modules (above) |
| `test-suite-*/` | Test applications and suites |
| `src/main/docs/guide/` | AsciiDoc user guide (`toc.yml` defines order) |
| `buildSrc/` | Convention plugins `io.micronaut.build.internal.mcp-*` |
| `gradle/libs.versions.toml` | Version catalog (Micronaut 5.2.x, MCP Java SDK 2.2.0) |
| `config/` | Checkstyle, license header, accepted API changes |
| `.github/workflows/` | CI, release, snapshot, GraalVM, Python docs-test workflows |
| `.agents/`, `.clinerules/` | Instructions for AI coding assistants (not part of the product) |
