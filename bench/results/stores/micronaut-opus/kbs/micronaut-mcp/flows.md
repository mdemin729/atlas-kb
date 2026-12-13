---
title: Runtime flows
summary: Sequence diagrams for server startup, an HTTP tools/call (plain JSON and SSE streaming), a STDIO request, and a Java SDK client connection with propagated Authorization.
order: 60
sources:
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpBlockingController.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpStreamingPolicy.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpTransportSecurityFilter.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/ToolRegistry.java
  - micronaut-mcp-client-java-sdk/src/main/java/io/micronaut/mcp/client/javasdk/McpClientFactory.java
---

# Runtime flows

## 1. Server startup

```mermaid
sequenceDiagram
    participant ctx as ApplicationContext
    participant proc as McpExecutableMethodProcessor
    participant reg as ToolRegistry and other registries
    participant boot as McpServerBootstrap
    participant fac as Server factory
    participant sdk as SDK server
    ctx->>proc: process each @McpPrimitive method
    proc->>reg: addMethod(beanDefinition, method)
    ctx->>boot: StartupEvent
    boot->>ctx: getBean(server type for transport and reactive)
    ctx->>fac: buildMcpServerSpec(transport, registries, spec beans)
    fac->>reg: getStatelessSyncSpecs() etc
    fac->>fac: drop listChanged and subscribe if stateless
    fac->>sdk: spec.build()
    sdk-->>boot: server instance
    Note over boot,sdk: ShutdownEvent calls close() on the server
```

The server type is `McpStatelessSyncServer`, `McpStatelessAsyncServer`, `McpSyncServer` or `McpAsyncServer` depending on `micronaut.mcp.server.transport` and `micronaut.mcp.server.reactive` (`McpServerBootstrap.java:64`). The SDK server receives its handler through the transport (`McpStatelessServerTransport.setMcpHandler` for HTTP).

## 2. HTTP tools/call, plain JSON

```mermaid
sequenceDiagram
    participant client as MCP client
    participant filter as McpTransportSecurityFilter
    participant ctrl as McpBlockingController
    participant policy as McpStreamingPolicy
    participant sdk as SDK stateless handler
    participant reg as ToolRegistry handler
    participant bean as Application @Tool method
    client->>filter: POST /mcp with Origin and MCP-Protocol-Version
    alt origin not allowed or bad version
        filter-->>client: 403 or 400 JSON-RPC error with null id
    end
    filter->>ctrl: route match
    ctrl->>policy: mayStream(request, body)
    policy-->>ctrl: false
    ctrl->>ctrl: validate JSON-RPC message
    ctrl->>sdk: handleRequest(transportContext, request)
    sdk->>reg: call handler on same blocking thread
    reg->>bean: invoke with bound arguments
    bean-->>reg: result or exception
    reg-->>sdk: CallToolResult with text or structuredContent
    sdk-->>ctrl: JSONRPCResponse
    ctrl-->>client: 200 application/json
```

Walkthrough:

- The filter only inspects requests whose matched route is declared by an `McpController` subclass, so other routes are untouched.
- `McpBlockingController` runs on `TaskExecutors.BLOCKING` (virtual threads where available) and the stateless sync server uses `immediateExecution(true)`, so the tool method runs on that same thread with the request's `PropagatedContext` (and thus `ServerRequestContext`, security, tracing).
- Exceptions inside the tool become `isError=true` results unless they are `McpError` or mapped by an application `McpErrorExceptionMapper`, in which case a JSON-RPC error is returned with HTTP `400` or `500`.

## 3. HTTP tools/call with SSE notifications

```mermaid
sequenceDiagram
    participant client as MCP client
    participant ctrl as McpBlockingController
    participant resp as StreamingJsonRpcResponse
    participant bean as Tool method with McpRequestContext
    client->>ctrl: POST /mcp, Accept application/json and text/event-stream
    ctrl->>ctrl: mayStream is true, tool declares McpRequestContext
    ctrl->>resp: create and store as request attribute
    ctrl-->>client: route returns, worker continues on blocking scheduler
    bean->>resp: context.progress(1, 3, message)
    resp-->>client: switch to text/event-stream, send progress event
    bean->>resp: context.log(INFO, message)
    resp-->>client: send log event
    bean-->>resp: result
    resp-->>client: final JSON-RPC response event, close stream
```

If the tool sends no notification, the response stays a plain JSON body. If the client does not accept both media types, notifications are dropped and the result is returned as JSON. `isClientDisconnected()` lets the method notice that the client went away; the invocation is not cancelled.

## 4. STDIO request with elicitation

```mermaid
sequenceDiagram
    participant host as MCP host process
    participant tp as GracefulListingServerTransportProvider
    participant sdk as McpSyncServer
    participant bean as Tool method
    host->>tp: tools/call on stdin
    tp->>sdk: session handles request
    sdk->>bean: invoke with McpRequestContext
    bean->>sdk: context.elicit(request)
    sdk-->>host: elicitation/create on stdout
    host-->>sdk: ElicitResult on stdin
    sdk-->>bean: ElicitResult
    bean-->>sdk: result
    sdk->>tp: JSONRPCResponse
    tp-->>host: response on stdout (Method not found on list calls mapped to empty list)
```

When no HTTP server is on the classpath, `McpStdioApplication` keeps the application alive as the embedded application.

## 5. Java SDK client call with propagated Authorization

```mermaid
sequenceDiagram
    participant user as Incoming HTTP request
    participant app as Application code
    participant tools as McpClientTools primary bean
    participant client as McpSyncClient named weather
    participant hp as AuthorizationPropagationHeadersProvider
    participant remote as Remote MCP server
    user->>app: request with Authorization Bearer token
    app->>tools: tools()
    tools->>client: listTools in caller context on virtual thread
    client->>hp: headers(connection)
    hp-->>client: Authorization from ServerRequestContext
    client->>remote: POST tools/list with Authorization
    remote-->>client: tool list
    client-->>tools: McpClientTool list, not cached since headers are dynamic
    tools-->>app: tools of all reachable connections
```

The client bean is created and initialized on first lookup (`McpClientFactory.mcpSyncClient`). If initialization fails asynchronously, the bean is destroyed and recreated on the next lookup. A connection whose server is unreachable is skipped by the primary `McpClientTools` with a warning.
