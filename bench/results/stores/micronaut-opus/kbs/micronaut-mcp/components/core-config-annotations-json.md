---
title: Configuration, annotations and JSON (micronaut-mcp, -annotations, -java-sdk-json)
summary: The three foundation modules - user-facing MCP primitive annotations, shared micronaut.mcp.* configuration beans and classpath prompts, and the Micronaut Serde bridge for the MCP Java SDK JSON API.
order: 50
sources:
  - micronaut-mcp-annotations/src/main/java/io/micronaut/mcp/annotations
  - micronaut-mcp/src/main/java/io/micronaut/mcp/conf
  - micronaut-mcp/src/main/java/io/micronaut/mcp/primitives
  - micronaut-mcp-java-sdk-json/src/main/java/io/micronaut/mcp/server/json
  - micronaut-mcp-java-sdk-json/src/main/resources/META-INF/services/io.modelcontextprotocol.json.McpJsonMapperSupplier
---

# Configuration, annotations and JSON

These modules contain no protocol logic. They are the shared foundation that the [server](server.md) and [client](clients.md) modules build on.

## micronaut-mcp-annotations

A dependency-free jar of runtime-retained annotations (`micronaut-mcp-annotations/src/main/java/io/micronaut/mcp/annotations`). Each primitive annotation is meta-annotated with `@McpPrimitive`, which is the stereotype the server's `McpExecutableMethodProcessor` listens for.

| Annotation | Target | Meaning |
|---|---|---|
| `@Tool` | method | MCP tool. `name` (default: method name via `Tool.ELEMENT_NAME`), `title`, `description`, `annotations = @ToolAnnotations(...)` with `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`, `returnDirect` |
| `@ToolArg` | parameter | Property name and description of a tool input property |
| `@Prompt` / `@PromptArg` | method / parameter | MCP prompt and its arguments |
| `@Resource` | method | Static resource with a URI |
| `@ResourceTemplate` | method | Resource with a URI template; template variables bind to parameters |
| `@PromptCompletion` / `@ResourceCompletion` | method | Argument completion for a prompt or resource template |
| `@Icon` / `@Icons` | method | Icons of a primitive |
| `@Meta` / `@MetaEntries` | method | `_meta` entries (keys validated against the MCP key grammar in `AbstractMcpMethodRegistry`) |
| `@Audience` | method | Resource audience hint |

The Javadoc of `@Tool` notes it was forked from the Quarkiverse `quarkus-mcp-server` project's `Tool` annotation.

## micronaut-mcp (shared configuration)

### Server configuration (`io.micronaut.mcp.conf.server`)

| Interface | Prefix | Notes |
|---|---|---|
| `McpServerConfiguration` | `micronaut.mcp.server` | `enabled`, `transport` (`Transport.HTTP` / `Transport.STDIO`), `reactive`, `endpoint` (`/mcp`). The properties bean exists only if `transport` is set (`McpServerConfigurationProperties.java:23`) |
| `McpServerInfoConfiguration` | `micronaut.mcp.server.info` | Server `name`, `version`, `title`, `description`, `website-url`, `icons` (`IconConfiguration`), `instructions`. `McpServerInfoConfigurationWarning` exists for missing info (behaviour not traced) |
| `ToolsConfiguration` | `micronaut.mcp.server.tools` | `list-changed` |
| `PromptsConfiguration` | `micronaut.mcp.server.prompts` | `list-changed` |
| `ResourcesConfiguration` | `micronaut.mcp.server.resources` | `list-changed`, `subscribe` |
| `TransportSecurityConfiguration` | `micronaut.mcp.server.transport-security` | `enabled` (true), `allowed-origins`, `allow-loopback-origins` (true) |

### Client configuration (`io.micronaut.mcp.conf.client`)

See [MCP clients](clients.md#shared-configuration-micronaut-mcp). `McpClientConfiguration.getTransport()` and `micronaut.mcp.client.transport` are deprecated since 2.2.0 and have no effect; the prefix where a connection is declared (`micronaut.mcp.client.http` or `micronaut.mcp.client.stdio`) decides its transport.

### Classpath prompts (`io.micronaut.mcp.primitives`)

`ClasspathPrompt` is an `@EachProperty("micronaut.mcp.classpath-prompts")` bean with `name`, `title`, `description`, `path` (without `classpath:`), and `arguments` (`PromptArgument`). The server's `ClasspathPromptFactory` reads the files at startup and fills argument placeholders using `StringInterpolator` (`micronaut-mcp/src/main/java/io/micronaut/mcp/primitives/utils/StringInterpolator.java`; placeholder syntax not traced here). Example prompt files live in `micronaut-mcp-client-java-sdk/src/test/resources/prompts/`.

### Micronaut HTTP client exchange (`io.micronaut.mcp.client.http`)

`MicronautMcpHttpClients` and `MicronautMcpHttpExchange` implement the Streamable HTTP client side on top of Micronaut's `StreamingHttpClient`, shared by both client modules. `McpHttpSessionNotFoundException` signals that the server dropped the session. These classes require `micronaut-http-client` at run time; the module only has it `compileOnly`.

## micronaut-mcp-java-sdk-json

Implements the SDK's JSON SPI with Micronaut:

| Class | Role |
|---|---|
| `MicronautMcpJsonMapper` | `io.modelcontextprotocol.json.McpJsonMapper` over Micronaut `JsonMapper` (Serde by default) |
| `McpJsonFactory` | Singleton beans `McpJsonMapper` and SDK `JsonSchemaValidator` (`MicronautJsonSchemaValidator`, backed by `micronaut-json-schema-validation`) |
| `MicronautMcpJsonMapperSupplier` | `McpJsonMapperSupplier` registered in `META-INF/services` so the SDK finds the Micronaut mapper outside dependency injection, using `JsonMapper.createDefault()` |
| `McpSchemaSerdeImports` / `McpSchemaSerdeImport` | `@SerdeImport`s for SDK `McpSchema` types that need compile-time serde metadata |
| `io.micronaut.mcp.server.McpIntrospection` | Deprecated (2.2.0) empty placeholder kept for binary compatibility |

A GraalVM `reflect-config.json` is shipped under `META-INF/native-image/io.micronaut.mcp.java.sdk.json/`.

This module was split out of the server jar in 2.2.0; the server build adds it to the japicmp "new archives" so the binary-compatibility check still sees the classes the 2.1 server jar contained (`micronaut-mcp-server-java-sdk/build.gradle.kts:43`). It declares `binaryCompatibility.enabledAfter("2.2.0")`.

## Why a separate JSON module

Both the server and the Java SDK client need the same SDK JSON mapper; putting it in its own module lets the client depend on it without pulling the server. It also exposes `mcp-core` as an `api` dependency, so depending on any Micronaut MCP SDK module brings the SDK.
