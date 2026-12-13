---
title: Runtime flows
summary: Sequence diagrams for startup registration of MCP primitives, an HTTP tool call through the controller, and a client connection to a remote server.
order: 30
sources:
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/McpExecutableMethodProcessor.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java
  - micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java
---

# Runtime flows

## Startup: registering primitives

```mermaid
sequenceDiagram
    participant ctx as Micronaut context
    participant proc as McpExecutableMethodProcessor
    participant reg as Registries
    participant boot as McpServerBootstrap
    participant sdk as SDK server bean
    ctx->>proc: process(bean, method) for each @McpPrimitive method
    proc->>reg: addMethod to Tool/Prompt/Resource/Completion registry
    ctx->>boot: StartupEvent
    boot->>sdk: getBean by transport and reactive flag
    reg-->>sdk: specifications (via server factories)
    ctx->>boot: ShutdownEvent
    boot->>sdk: close
```

Method processing happens when beans are defined; the SDK server bean is created on `StartupEvent` and assembled from registry specifications.

## HTTP tool call

```mermaid
sequenceDiagram
    participant c as MCP client
    participant f as McpTransportSecurityFilter
    participant ctl as McpController
    participant h as McpStatelessServerHandler
    participant t as Tool method
    c->>f: POST /mcp tools/call
    f->>f: check Origin and MCP-Protocol-Version
    f->>ctl: forward if valid (else 403 or 400)
    ctl->>ctl: parse JSON-RPC, McpStreamingPolicy.mayStream
    ctl->>h: handleRequest(transportContext, request)
    h->>t: bind arguments, invoke
    t-->>h: result
    h-->>ctl: JSONRPCResponse
    ctl-->>c: 200 JSON or event stream
```

Errors raised by the tool are mapped through `McpErrorExceptionMapper` implementations (validation, conversion, serde) into JSON-RPC errors; an invalid body is answered 400 with `id: null`.

## Client connection

```mermaid
sequenceDiagram
    participant app as Application bean
    participant f as McpClientFactory
    participant tr as Transport
    participant srv as Remote MCP server
    app->>f: inject client for named connection
    f->>tr: build HTTP or stdio transport from config
    f->>srv: initialize
    alt initialize fails
        f->>tr: close client and transport
    else ok
        f-->>app: client, closed on bean destroy
    end
```

For HTTP connections, headers come from `headers` config plus any `McpClientHeadersProvider` beans evaluated per request.
