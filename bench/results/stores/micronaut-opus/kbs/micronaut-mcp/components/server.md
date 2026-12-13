---
title: MCP server (micronaut-mcp-server-java-sdk)
summary: How the server module turns @Tool/@Prompt/@Resource methods into MCP Java SDK servers, the HTTP controllers, STDIO app, request context, error mapping, transport security and metrics.
order: 30
sources:
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server
  - micronaut-mcp-server-java-sdk/build.gradle.kts
---

# MCP server (micronaut-mcp-server-java-sdk)

This module is the heart of the repository. It does not implement the MCP protocol itself — the MCP Java SDK does — but it builds SDK server specifications from Micronaut beans and wires a transport to the host application.

## Package map

| Package | Role | Key classes |
|---|---|---|
| `io.micronaut.mcp.server` | Bootstrap, shared factory logic, capabilities, icons | `McpServerBootstrap`, `AbstractMcpServerFactory`, `ServerCapabilitiesFactory`, `McpIconFactory` |
| `...server.registry` | Collect annotated methods and produce SDK specifications | `McpExecutableMethodProcessor`, `ToolRegistry`, `PromptRegistry`, `ResourceRegistry`, `ResourceTemplateRegistry`, `CompletionRegistry`, `AbstractMcpMethodRegistry`, argument binders |
| `...server.stateless` (+ `.sync`, `.async`) | HTTP transport (stateless SDK server) | `McpController`, `McpBlockingController`, `McpReactiveController`, `McpStreamingPolicy`, `StreamingJsonRpcResponse`, `McpTransportSecurityFilter`, `McpStatelessServerFactory`, `McpStatelessSyncServerFactory`, `McpStatelessAsyncServerFactory` |
| `...server.stdio` (+ `.sync`, `.async`) | STDIO transport (stateful SDK server) | `StdioServerTransportProviderFactory`, `GracefulListingServerTransportProvider`, `McpStdioApplication`, `McpServerSyncFactory`, `McpServerAsyncFactory` |
| `...server.context` | Per-request context given to primitives | `McpRequestContext`, `DefaultMcpRequestContext`, `BlockingMcpRequestContext`, `McpNotificationEmitter`, `HttpRequestMcpTransportContext`, `DefaultMcpTransportContextExtractor` |
| `...server.exceptions` | Map exceptions to JSON-RPC / tool errors | `McpErrorExceptionMapper`, `InputErrorMapper`, mappers for constraint violation, conversion, Serde, Jackson `InvalidFormatException`, unsatisfied argument; `JsonRrpcResponseUtils` |
| `...server.observability` | Operation observation | `McpServerObserver`, `MicrometerMcpServerObserver`, `MetricsConfigurationProperties` |
| `...server.tools` | Built-in primitives | `FetchTool`/`FetchToolFactory`, `SearchTool`/`SearchToolFactory`, `ClasspathPromptFactory` |

The whole module is gated by `@Requires(property = "micronaut.mcp.server.enabled", notEquals = "false")` in `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/package-info.java:21`.

## Building the server

```mermaid
flowchart TD
    proc["McpExecutableMethodProcessor"]
    regs["Registries<br/>Tool / Prompt / Resource /<br/>ResourceTemplate / Completion"]
    caps["ServerCapabilitiesFactory"]
    userSpecs["Application spec beans<br/>e.g. SyncToolSpecification"]
    factory["AbstractMcpServerFactory subclass<br/>(one of four)"]
    spec["SDK server specification"]
    srv["SDK server bean"]
    boot["McpServerBootstrap"]
    proc -->|"addMethod per @McpPrimitive method"| regs
    regs --> caps
    regs -->|"getStatelessSyncSpecs() etc."| factory
    userSpecs --> factory
    caps --> factory
    factory -->|"buildMcpServerSpec"| spec
    spec -->|"build()"| srv
    boot -->|"getBean on StartupEvent, close on ShutdownEvent"| srv
```

1. **Discovery.** `McpExecutableMethodProcessor` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/McpExecutableMethodProcessor.java:57`) is an `ExecutableMethodProcessor<McpPrimitive>`. Every bean method annotated with an `@McpPrimitive` stereotype is dispatched to the right registry; an unknown stereotype throws `IllegalStateException`.
2. **Specifications.** Each registry extends the sealed `AbstractMcpMethodRegistry` and produces four lists — sync, async, stateless sync, stateless async specs — so the same method can serve any server flavour.
3. **Capabilities.** `ServerCapabilitiesFactory` advertises `tools`, `prompts`, `resources`, `completions` only when at least one primitive (annotated or bean) of that kind exists or the corresponding `list-changed` is configured; it advertises `logging` when any method declares `McpRequestContext` (`ServerCapabilitiesFactory.java:120`).
4. **Factory.** `AbstractMcpServerFactory.buildMcpServerSpec` concatenates application-declared spec beans with registry specs, strips notification capabilities for stateless servers, and calls `createMcpServerSpec`. Server info (`micronaut.mcp.server.info.*`) is validated: icon and `website-url` must be http(s) URLs without credentials.
5. **Bootstrap.** `McpServerBootstrap` fetches the one SDK server type matching transport × reactive and closes it on shutdown.

The stateless sync factory sets `immediateExecution(true)` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/sync/McpStatelessSyncServerFactory.java:91`) because `McpBlockingController` already runs on the blocking executor; primitives therefore run on the same thread as the request and see its propagated context.

## Tools in detail (`ToolRegistry`)

- **Name** defaults to the method name; `@Tool(name=...)` overrides it. Title, description and `@Tool.ToolAnnotations` hints are copied; hints identical to the defaults are omitted.
- **Input schema.** If a non-`@ToolArg` parameter's type is annotated with `@JsonSchema` (from `micronaut-json-schema`), its generated schema is the whole input schema and a `JsonMapperTypedCallToRequestArgumentBinder` binds the request arguments to it. Otherwise an object schema is built with one property per unbound parameter; object-typed parameters with a generated schema are embedded (with `$schema` removed, `$id` kept) (`ToolRegistry.java:332`).
- **Bound parameters** — `McpTransportContext`, `McpSchema.CallToolRequest`, and `McpRequestContext` — are injected and excluded from the schema.
- **Output.** If the return type has a generated JSON schema it becomes the tool `outputSchema` and the result is returned as `structuredContent`; a `null` result is a tool error. Otherwise strings/enums become text and other objects are serialized with Micronaut's `JsonMapper`. Returning `McpSchema.CallToolResult` passes it through.
- **Errors** (`ToolRegistry.java:234`): an exception handled by an `InputErrorMapper` (validation, conversion, binding errors) becomes a tool result with `isError=true` so the model can correct itself; an `McpError`, or an exception mapped by an application `McpErrorExceptionMapper`, becomes a JSON-RPC protocol error; anything else is logged and returned as `Tool <name> failed` with `isError=true`. Log output strips control characters.

Prompts, resources, resource templates and completions follow the same pattern with their own binders (`DefaultGetPromptRequestArgumentBinder`, `DefaultReadResourceRequestArgumentBinder`, `DefaultUriTemplateReadResourceRequestArgumentBinder`, `DefaultCompleteRequestArgumentBinder`).

## HTTP transport

`McpBlockingController` (default) or `McpReactiveController` (`reactive=true`) maps `POST ${micronaut.mcp.server.endpoint:/mcp}`. Both delegate to the sealed base `McpController.handle` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java:105`), which:

- validates the body is a single JSON-RPC 2.0 object (batches, wrong `jsonrpc`, non-string `method`, bad `id` or `params` → `400` with an `INVALID_REQUEST` error and `id: null`);
- answers `logging/setLevel` itself (unsupported on stateless HTTP);
- forwards requests to the SDK `McpStatelessServerHandler` and notifications likewise (notifications answer `202 Accepted`);
- maps JSON-RPC error codes to HTTP status: parse/invalid request/method not found/invalid params → `400`, others → `500`; non-`McpError` exceptions are logged and hidden behind `Internal error`.

`McpStatelessServerFactory` provides an `McpStatelessServerTransport` whose only job is to capture the SDK handler and an `McpStatelessServerHandler` proxy that the controller injects.

**Streaming.** `McpStreamingPolicy.mayStream` returns true only when the request targets a primitive that declares `McpRequestContext` (`ToolRegistry.mayNotify` etc.) and the `Accept` header lists both `application/json` and `text/event-stream` with non-zero quality. In that case the controller wraps the response in a `StreamingJsonRpcResponse`, stored as request attribute `McpNotificationEmitter.ATTRIBUTE`, which switches to SSE on the first notification. The blocking controller then subscribes on the blocking scheduler so the route can return while the primitive runs.

**Transport security.** `McpTransportSecurityFilter` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpTransportSecurityFilter.java:62`) is a `@ServerFilter` on all paths that acts only when the matched route belongs to `McpController`. It runs just before `ServerFilterPhase.SECURITY` (after CORS, metrics and tracing, before authentication) and rejects:

- multiple `Origin` headers or an origin not allowed → `403`;
- multiple or unsupported `MCP-Protocol-Version` headers → `400` (supported versions come from the SDK transport).

Loopback origins (`http(s)://localhost|127.0.0.1|[::1]`) are allowed by default. Invalid `allowed-origins` entries fail startup with a `ConfigurationException` because the filter is a `@Context` bean.

## STDIO transport

- `StdioServerTransportProviderFactory` wraps the SDK `StdioServerTransportProvider` over `System.in`/`System.out` in `GracefulListingServerTransportProvider`, which rewrites `Method not found` responses to list requests (e.g. `tools/list` on a server with no tools) into empty lists via `JsonRrpcResponseUtils.map`.
- `McpStdioApplication` is an `EmbeddedApplication` used only when no other one (e.g. Netty HTTP server) is present, so a CLI-style application keeps running as an MCP server.
- Stateful servers support `McpRequestContext.elicit` and `sample` (server-to-client requests). On a reactive server those calls must run on a blocking executor (`@ExecuteOn(TaskExecutors.BLOCKING)`), or they throw `IllegalStateException`.

## Request context

`McpRequestContext` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/context/McpRequestContext.java:44`, since 2.2.0) can be declared as a parameter of any primitive method. It offers `progress(...)` (only if the client sent a progress token), `log(level, logger, message)`, `isClientDisconnected()`, `elicit(...)` and `sample(...)`. Over HTTP without streaming, notifications are silently dropped.

## Observability

`AbstractMcpMethodRegistry` wraps every primitive invocation in observations from all `McpServerObserver` beans. Observer failures are caught (except `VirtualMachineError`), logged once with a stack trace and later at debug level, and never fail the operation. The bundled `MicrometerMcpServerObserver` records the timer `mcp.server.operation.duration` tagged `mcp.method.name`, `mcp.primitive.name`, `error.type`; tool results with `isError=true` are tagged with `McpServerObserver.TOOL_ERROR`. The primitive name tag uses the declared name, not the request value, so tag cardinality stays bounded.

## Built-in primitives

| Primitive | Activation | Notes |
|---|---|---|
| `fetch` tool | Application provides a `FetchTool` bean | Input `FetchRequest`, output `FetchResponse`, schemas generated at compile time; registered for all four server flavours (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/tools/fetch/FetchToolFactory.java`) |
| `search` tool | Application provides a `SearchTool` bean | Same pattern with `SearchRequest`/`SearchResponse` |
| Classpath prompts | `micronaut.mcp.classpath-prompts.<name>` entries | Text loaded at startup from `classpath:<path>`; arguments interpolated with `StringInterpolator`; missing resources fail startup (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/tools/ClasspathPromptFactory.java:52`) |

The fetch/search pair matches the tool shape some AI hosts expect for "deep research" connectors; that motivation is not stated in the code.

## Non-obvious behaviour

- Without `micronaut.mcp.server.transport`, nothing in this module activates even if the jar is on the classpath (registries `@Requires(beans = McpServerConfiguration.class)`).
- `ToolRegistry` converts structured content to a `Map` through Micronaut's mapper when the SDK uses a different `McpJsonMapper`, keeping wire output identical and avoiding reflection in native images.
- `McpController` passes `params` as Micronaut `JsonNode` trees directly when the mapper is `MicronautMcpJsonMapper`; otherwise it converts them to `Map`.
- The HTTP TCK in `test-suite-mcp-http-tck` discovers server implementations through `META-INF/services/io.micronaut.mcp.server.McpHttpServerSupplier`.
