---
title: Micronaut MCP
summary: Micronaut modules that let applications act as Model Context Protocol servers (stateless HTTP or stdio) and as MCP clients (MCP Java SDK or LangChain4j).
order: 0
sources:
  - README.md
  - settings.gradle
---

# Micronaut MCP

Micronaut MCP (`micronaut-projects/micronaut-mcp`, release 2.2.0) is a multi-module Gradle library for the Model Context Protocol. On the server side, annotating bean methods with `@Tool`, `@Prompt`, `@Resource`, `@ResourceTemplate` or completion annotations publishes them as MCP primitives. They are served either over a single `POST /mcp` Streamable HTTP endpoint (stateless, sync or reactive) or over stdio.

On the client side, two alternative modules connect a Micronaut app to remote MCP servers using named connections declared in configuration: one builds on the MCP Java SDK and the other on LangChain4j. Shared modules hold the configuration contracts, annotations and a Micronaut Serde based JSON adapter for the SDK.

Technologies: Java, Micronaut 5.2, Micronaut Serde, Micronaut JSON Schema, MCP Java SDK 2.2.0, LangChain4j, Reactor, Micrometer, Gradle, GraalVM native image.

```mermaid
flowchart LR
    agent["MCP clients / AI agents"] -->|"POST /mcp or stdio"| server["micronaut-mcp-server-java-sdk"]
    server --> shared["micronaut-mcp + annotations + java-sdk-json"]
    clients["client-java-sdk / client-langchain4j"] --> shared
    clients -->|"HTTP or stdio"| remote["Remote MCP servers"]
```

## Pages

- [Architecture](architecture.md): modules, dependencies, design decisions and directory layout.
- [Interfaces](interfaces.md): published artifacts, the `/mcp` endpoint, configuration properties, and consumed libraries and servers.
- [Runtime flows](flows.md): startup registration, an HTTP tool call, and client connection sequences.
- [Annotations module](components/annotations.md): every primitive annotation with its attributes, defaults and startup-time constraints (`@Meta`, `@Icon`, priority, audience), and how `McpExecutableMethodProcessor` discovers them.
- [Server module](components/server.md): controllers, registries, stdio, transport security, metrics.
- [Client modules](components/clients.md): Java SDK and LangChain4j clients, connection configuration, health.
- [Development](development.md): build, test suites, CI and release process.
