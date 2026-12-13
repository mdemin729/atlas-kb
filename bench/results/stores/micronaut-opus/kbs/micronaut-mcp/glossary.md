---
title: Glossary
summary: MCP protocol terms and Micronaut MCP-specific names (primitive, stateless server, streaming policy, connection, headers provider) explained for newcomers.
order: 80
sources:
  - micronaut-mcp-annotations/src/main/java/io/micronaut/mcp/annotations
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf
---

# Glossary

| Term | Meaning |
|---|---|
| MCP | Model Context Protocol: JSON-RPC 2.0 based protocol through which AI hosts discover and call tools, prompts and resources offered by servers |
| MCP Java SDK | `io.modelcontextprotocol.sdk:mcp-core`; the protocol implementation this library wraps |
| Primitive | A server capability item: tool, prompt, resource, resource template or completion. Annotations are marked with `@McpPrimitive` |
| Tool | Function a model can call (`tools/call`); declared with `@Tool` |
| Prompt | Parameterized message template (`prompts/get`); `@Prompt` or classpath prompts |
| Resource / resource template | Readable content addressed by URI (`resources/read`); templates use URI templates with variables |
| Completion | Suggestions for prompt arguments or template variables (`completion/complete`) |
| Transport | `HTTP` (Streamable HTTP, `POST /mcp`) or `STDIO` (stdin/stdout), enum `io.micronaut.mcp.conf.Transport` |
| Stateless server | SDK `McpStatelessSyncServer` / `McpStatelessAsyncServer` used for HTTP: no sessions, no server-initiated notifications or requests |
| Reactive | `micronaut.mcp.server.reactive=true`: async SDK servers and primitives returning `Publisher`/`Mono` run without the blocking executor |
| Specification (spec) | SDK objects such as `McpStatelessServerFeatures.SyncToolSpecification` pairing a primitive definition with its handler; registries produce them, applications may declare them as beans |
| Registry | `ToolRegistry`, `PromptRegistry`, `ResourceRegistry`, `ResourceTemplateRegistry`, `CompletionRegistry` — hold annotated methods and build specs |
| Request context | `McpRequestContext`: parameter giving progress, log, disconnect check, elicitation and sampling |
| Streaming policy | `McpStreamingPolicy`: decides whether an HTTP response may become an SSE stream |
| Transport security | `McpTransportSecurityFilter`: Origin and `MCP-Protocol-Version` validation on the MCP route |
| Elicitation | Server asks the user (through the client) for input; STDIO only |
| Sampling | Server asks the client to run an LLM completion; STDIO only on the server side; clients implement `McpSamplingHandler` |
| Connection | A named client target under `micronaut.mcp.client.http.<name>` or `micronaut.mcp.client.stdio.<name>`; the name qualifies client beans |
| Headers provider | `McpClientHeadersProvider`: computes per-request headers for HTTP connections (e.g. propagated `Authorization`) |
| Tool provider | LangChain4j `McpToolProvider`, exposing MCP tools to AI services |
| TCK | `test-suite-mcp-http-tck`: compatibility test suite for the HTTP server |
| Fetch / Search tool | Built-in `fetch` and `search` tools enabled by providing `FetchTool` / `SearchTool` beans |
