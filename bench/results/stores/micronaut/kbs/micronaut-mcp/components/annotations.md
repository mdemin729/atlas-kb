---
title: Annotations module
summary: The micronaut-mcp-annotations module, which defines @Tool, @Prompt, @Resource and related annotations that mark Micronaut bean methods as MCP primitives.
order: 40
sources:
  - micronaut-mcp-annotations/src/main/java/io/micronaut/mcp/annotations/Tool.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/McpExecutableMethodProcessor.java
---

# Annotations module

`micronaut-mcp-annotations` has no dependencies beyond the Micronaut build plugin (`micronaut-mcp-annotations/build.gradle.kts`). It only holds annotation types in `io.micronaut.mcp.annotations`.

| Annotation | Purpose |
|---|---|
| `Tool`, `ToolArg` | MCP tool. `Tool` has `name` (defaults to the method name via the `ELEMENT_NAME` sentinel), `title`, `description` and nested `ToolAnnotations` (`readOnlyHint`, `destructiveHint` default true, `idempotentHint`, `openWorldHint` default true, `returnDirect`). |
| `Prompt`, `PromptArg` | MCP prompt and its arguments |
| `Resource`, `ResourceTemplate` | Fixed resource, or a URI-template resource |
| `PromptCompletion`, `ResourceCompletion` | Argument completion providers |
| `Meta`, `MetaEntries`, `Icon`, `Icons`, `Audience` | Metadata, icons and audience on primitives |
| `McpPrimitive` | Meta-annotation present on every primitive annotation |

`Tool` is documented as forked from the Quarkus MCP server extension's annotation (`Tool.java` Javadoc).

## How they are used

Annotated methods must be on Micronaut beans (e.g. `@Singleton`). `McpExecutableMethodProcessor` is an `ExecutableMethodProcessor<McpPrimitive>`; for each method it checks stereotypes in order Prompt, Tool, Resource, ResourceTemplate, PromptCompletion, ResourceCompletion and hands it to the corresponding registry, throwing `IllegalStateException` otherwise (`McpExecutableMethodProcessor.java:57`). See [Server](server.md).
