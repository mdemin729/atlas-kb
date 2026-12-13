---
title: Interfaces
summary: What Micronaut MCP publishes (Maven artifacts, the POST /mcp endpoint, stdio MCP server, config properties, metrics) and what it consumes (MCP SDK, LangChain4j, Micronaut modules, remote MCP servers).
order: 20
provides:
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp"
    note: Configuration contracts and shared client helpers
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-annotations"
    note: "@Tool, @Prompt, @Resource and related annotations"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-java-sdk-json"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-server-java-sdk"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-client-java-sdk"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-client-langchain4j"
  - kind: package
    name: "io.micronaut.mcp:micronaut-mcp-bom"
  - kind: http-endpoint
    name: "POST /mcp"
    note: MCP Streamable HTTP endpoint of a server with transport HTTP; path set by micronaut.mcp.server.endpoint
  - kind: rpc-service
    name: "Model Context Protocol server"
    note: Tools, prompts, resources, completions over JSON-RPC 2.0, via HTTP or stdio
consumes:
  - kind: package
    name: "io.modelcontextprotocol.sdk:mcp-core"
  - kind: package
    name: "dev.langchain4j:langchain4j-mcp"
  - kind: package
    name: "io.micronaut.serde:micronaut-serde-api"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-validation"
  - kind: package
    name: "io.micronaut.jsonschema:micronaut-json-schema-utils"
  - kind: package
    name: "io.micronaut.validation:micronaut-validation"
  - kind: package
    name: "io.micronaut:micronaut-json-core"
  - kind: package
    name: "io.micronaut:micronaut-core-reactive"
  - kind: package
    name: "io.micronaut.micrometer:micronaut-micrometer-core"
    note: Optional, for server metrics
  - kind: package
    name: "io.micronaut:micronaut-management"
    note: Optional, for the LangChain4j client health indicator
  - kind: rpc-service
    name: "Model Context Protocol server"
    note: Remote MCP servers the clients connect to, URL or command configured per connection
---

# Interfaces

Micronaut MCP is a set of libraries, so its boundary is mostly published artifacts, the MCP endpoint a host application serves, and configuration properties. It owns no datastores, topics or CLI commands. Maven group and artifact IDs below follow the module names and the `io.micronaut.mcp` group shown in the README badge; the artifact coordinates are not set explicitly in the Gradle files read, so verify against Maven Central.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.micronaut.mcp:micronaut-mcp` | Config interfaces (`McpServerConfiguration`, `McpClientHttpConfiguration`, ...) | `micronaut-mcp/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-annotations` | Primitive annotations | `micronaut-mcp-annotations/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-java-sdk-json` | `MicronautMcpJsonMapper`, `MicronautJsonSchemaValidator` | `micronaut-mcp-java-sdk-json/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-server-java-sdk` | MCP server | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-client-java-sdk` | MCP client on the Java SDK | `micronaut-mcp-client-java-sdk/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-client-langchain4j` | MCP client on LangChain4j | `micronaut-mcp-client-langchain4j/build.gradle.kts` |
| package | `io.micronaut.mcp:micronaut-mcp-bom` | Bill of materials | `micronaut-mcp-bom/build.gradle.kts` |
| http-endpoint | `POST /mcp` | JSON-RPC 2.0 single message per request; 202 for notifications; may reply as event stream. Active when `transport=HTTP` (default). Origin and `MCP-Protocol-Version` validated | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/stateless/McpController.java:57` |
| rpc-service | Model Context Protocol server | Same primitives over stdio when `micronaut.mcp.server.transport=STDIO` | `micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/McpServerBootstrap.java:64` |
| other | Metric `mcp.server.operation.duration` | Micrometer timer; tags `mcp.method.name`, `mcp.primitive.name`, `error.type` | `.../observability/MicrometerMcpServerObserver.java:40` |
| other | Health indicator `mcp` | Client connectivity in the health endpoint (LangChain4j client) | `.../health/McpClientHealthIndicator.java:61` |
| other | Server config properties | See below | `micronaut-mcp/src/main/java/io/micronaut/mcp/conf/server/` |

### Configuration properties

| Prefix / property | Purpose | Evidence |
|---|---|---|
| `micronaut.mcp.server.enabled`, `.transport` (`HTTP`/`STDIO`), `.reactive`, `.endpoint` (`/mcp`) | Server mode | `McpServerConfiguration.java` |
| `micronaut.mcp.server.info.*`, `.tools.*`, `.prompts.*`, `.resources.*` | Server info and capabilities | `McpServerInfoConfiguration.java`, `ToolsConfiguration.java` |
| `micronaut.mcp.server.transport-security.enabled`, `.allowed-origins`, `.allow-loopback-origins` | DNS-rebinding protection | `TransportSecurityConfiguration.java` |
| `micronaut.mcp.server.metrics.enabled` | Metrics toggle | `MetricsConfigurationProperties.java:29` |
| `micronaut.mcp.classpath-prompts.<name>` | Prompts loaded from classpath | `ClasspathPrompt.java:28` |
| `micronaut.mcp.client.enabled`, `micronaut.mcp.client.http.<name>.*`, `micronaut.mcp.client.stdio.<name>.*` | Client connections | `McpClientHttpConfiguration.java`, `McpClientStdioConfiguration.java` |
| `endpoints.health.mcp.*` (prefix `HealthEndpoint.PREFIX + ".mcp"`) | Client health check | `McpClientHealthConfiguration.java:35` |
| `langchain4j.mcp.client.transport.stdio.*` | Legacy LangChain4j stdio config | `StdioMcpTransportConfiguration.java:26` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `io.modelcontextprotocol.sdk:mcp-core` | MCP Java SDK, version 2.2.0 (`managed-mcp-java-sdk`), exposed as `api` | `gradle/libs.versions.toml:28`, `micronaut-mcp-java-sdk-json/build.gradle.kts` |
| package | `dev.langchain4j:langchain4j-mcp` | LangChain4j MCP client | `gradle/libs.versions.toml:43` |
| package | `io.micronaut.serde:micronaut-serde-api` | Serialization of config/schemas | `micronaut-mcp/build.gradle.kts` |
| package | `io.micronaut.jsonschema:micronaut-json-schema-validation` / `-utils` / `-annotations` / processor | Tool JSON Schemas | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut.validation:micronaut-validation` | Argument validation | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-json-core` | JSON tree/mapper | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-core-reactive` | Client reactive helpers | `micronaut-mcp-client-java-sdk/build.gradle.kts` |
| package | `io.micronaut.micrometer:micronaut-micrometer-core` | Optional (`compileOnly`) | `micronaut-mcp-server-java-sdk/build.gradle.kts` |
| package | `io.micronaut:micronaut-management` | Optional (`compileOnly`) | `micronaut-mcp-client-langchain4j/build.gradle.kts` |
| package | `io.micronaut:micronaut-http-server`, `micronaut-http-client-core` | `compileOnly`; supplied by the host app | module build files |
| rpc-service | Model Context Protocol server | Remote servers at `micronaut.mcp.client.http.<name>.url` (Streamable HTTP) or spawned via `micronaut.mcp.client.stdio.<name>.command` | `McpClientHttpConfiguration.java:33`, `McpClientStdioConfiguration.java:39` |
| other | Micronaut HTTP service config `micronaut.http.services.<id>` | Optional, via `service-id` | `McpClientHttpConfiguration.java:94` |

No secrets are required by the libraries themselves; credentials reach remote servers through `headers` configuration or `McpClientHeadersProvider` beans.
