---
title: Micronaut MCP
summary: Micronaut integration for the Model Context Protocol - turns annotated beans into MCP servers (HTTP or STDIO) and provides MCP Java SDK and LangChain4j client beans.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut MCP

Micronaut MCP (`io.micronaut.mcp`, version `2.2.0`) is a set of libraries that integrate the **Model Context Protocol** into Micronaut applications. On the server side, an application annotates bean methods with `@Tool`, `@Prompt`, `@Resource`, `@ResourceTemplate`, `@PromptCompletion` or `@ResourceCompletion`, sets `micronaut.mcp.server.transport` to `HTTP` or `STDIO`, and the library builds an MCP Java SDK server around them — a stateless Streamable HTTP endpoint at `POST /mcp`, or a stdin/stdout server for local AI hosts.

On the client side, applications declare named connections (`micronaut.mcp.client.http.<name>` / `micronaut.mcp.client.stdio.<name>`) and get either MCP Java SDK clients plus a framework-neutral `McpClientTools` catalog, or LangChain4j `McpClient` and `McpToolProvider` beans with a health indicator. Both can forward the caller's `Authorization` header and use the JDK or the Micronaut HTTP client.

The library contains no protocol implementation of its own; it is the Micronaut glue around the MCP Java SDK (`io.modelcontextprotocol.sdk:mcp-core`) and LangChain4j (`dev.langchain4j:langchain4j-mcp`): dependency injection, configuration, compile-time JSON schemas and serialization through Micronaut Serde, HTTP routing, transport security, validation, Micrometer metrics and GraalVM native-image support.

**Main technologies:** Java 25, Micronaut 5 (core, HTTP server/client, Serde, JSON Schema, Validation, Micrometer, Management), Project Reactor, MCP Java SDK 2.2.0, LangChain4j, Gradle with Micronaut build plugins, JUnit 6.

## Context

```mermaid
flowchart LR
    host["AI host / MCP client"]
    subgraph app["Micronaut application"]
        server["micronaut-mcp-server-java-sdk"]
        beans["@Tool / @Prompt / @Resource beans"]
        clients["micronaut-mcp-client-java-sdk<br/>or micronaut-mcp-client-langchain4j"]
    end
    sdk["MCP Java SDK"]
    remote["Other MCP servers<br/>HTTP or STDIO"]
    host -->|"POST /mcp or stdio"| server
    server --> beans
    server --> sdk
    clients --> sdk
    clients -->|"MCP requests"| remote
```

## Pages

- [Architecture](architecture.md) — C4-style view of Micronaut MCP - the Gradle modules, how they depend on each other and on the MCP Java SDK and LangChain4j, and the design decisions behind transports and bean wiring.
- [Interfaces](interfaces.md) — Everything crossing the repository boundary - published io.micronaut.mcp Maven artifacts, the POST /mcp endpoint, STDIO transport, config keys, metrics, and the SDK/LangChain4j libraries consumed.
- [MCP server (micronaut-mcp-server-java-sdk)](components/server.md) — How the server module turns @Tool/@Prompt/@Resource methods into MCP Java SDK servers, the HTTP controllers, STDIO app, request context, error mapping, transport security and metrics.
- [MCP clients (Java SDK and LangChain4j)](components/clients.md) — How micronaut-mcp-client-java-sdk and micronaut-mcp-client-langchain4j create per-connection MCP client beans, transports, headers propagation, tool catalogs and health checks.
- [Configuration, annotations and JSON](components/core-config-annotations-json.md) — The three foundation modules - user-facing MCP primitive annotations, shared micronaut.mcp.* configuration beans and classpath prompts, and the Micronaut Serde bridge for the MCP Java SDK JSON API.
- [Runtime flows](flows.md) — Sequence diagrams for server startup, an HTTP tools/call (plain JSON and SSE streaming), a STDIO request, and a Java SDK client connection with propagated Authorization.
- [Development, testing and release](development.md) — How to build and test the Gradle multi-project (Java 25, GraalVM), what each test-suite project covers, the CI workflows, binary-compatibility checks and the release/snapshot pipeline.
- [Glossary](glossary.md) — MCP protocol terms and Micronaut MCP-specific names (primitive, stateless server, streaming policy, connection, headers provider) explained for newcomers.
