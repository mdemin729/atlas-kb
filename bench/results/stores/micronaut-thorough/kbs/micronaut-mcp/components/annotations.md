---
title: Annotations module
summary: The micronaut-mcp-annotations module - every annotation (@Tool, @Prompt, @Resource, @ResourceTemplate, completions, @Meta, @Icon) with its attributes, defaults, constraints and how the server picks them up.
order: 40
sources:
  - micronaut-mcp-annotations
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/McpExecutableMethodProcessor.java
  - micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/AbstractMcpMethodRegistry.java
---

# Annotations module

`micronaut-mcp-annotations` holds only annotation types (plus the `Audience` enum) in package `io.micronaut.mcp.annotations`. Its build file applies just the `io.micronaut.build.internal.mcp-module` plugin (`micronaut-mcp-annotations/build.gradle.kts`). The only Micronaut type it uses is `io.micronaut.context.annotation.Executable`, in `McpPrimitive`. There is no logic here. Validation and conversion live in the server module, see [Server](server.md).

## Inventory

| Annotation | Target | Required attributes | Notes |
|---|---|---|---|
| `Tool` | method | none | MCP tool |
| `ToolArg` | parameter | none | Name and description of a tool parameter |
| `Prompt` | method | none | MCP prompt |
| `PromptArg` | parameter | none | Name and description of a prompt parameter |
| `Resource` | method | `uri` | Fixed-URI resource |
| `ResourceTemplate` | method | `uriTemplate` | RFC 6570 template resource |
| `PromptCompletion` | method | none (`name` defaults to element name) | Completion for a prompt |
| `ResourceCompletion` | method | `uri` | Completion for a resource |
| `Meta` / `MetaEntries` | method | `key`, `value` | Repeatable `_meta` entry (since 2.2.0) |
| `Icon` / `Icons` | method | `src` | Repeatable icon (since 2.2.0) |
| `Audience` | enum `USER`, `ASSISTANT` | - | Used by `Resource` and `ResourceTemplate` (since 2.2.0) |
| `McpPrimitive` | annotation type | - | Meta-annotation marking primitives |

All annotations have `RUNTIME` retention. `Tool`, `Prompt`, `Resource`, `ResourceTemplate`, `PromptCompletion` and `ResourceCompletion` are each annotated with `@McpPrimitive`. `Meta`, `Icon` and their containers are not, so they only add metadata to a method that is already a primitive: the Javadoc says they are ignored otherwise.

## McpPrimitive and discovery

`McpPrimitive` (`micronaut-mcp-annotations/src/main/java/io/micronaut/mcp/annotations/McpPrimitive.java`) carries `@Executable(processOnStartup = true)`. Because it is a stereotype of each primitive annotation, Micronaut treats the annotated methods as executable methods, and processes them at startup. Annotated methods must therefore sit on Micronaut beans (the Javadoc uses `@Singleton`).

`McpExecutableMethodProcessor` is an `ExecutableMethodProcessor<McpPrimitive>`, enabled only with `@Requires(beans = McpServerConfiguration.class)`. For each method it tests stereotypes in this order and delegates to the first match (`McpExecutableMethodProcessor.java:57`):

1. `Prompt` -> `PromptRegistry`
2. `Tool` -> `ToolRegistry`
3. `Resource` -> `ResourceRegistry`
4. `ResourceTemplate` -> `ResourceTemplateRegistry`
5. `PromptCompletion` -> `CompletionRegistry`
6. `ResourceCompletion` -> `CompletionRegistry`
7. otherwise `IllegalStateException("Unknown method: ...")`

The order means a method carrying two primitive annotations is registered only as the first match, not as both.

```mermaid
flowchart LR
    ann["@Tool / @Prompt / @Resource / ...<br/>(meta-annotated @McpPrimitive)"]
    proc["McpExecutableMethodProcessor"]
    tr["ToolRegistry"]
    pr["PromptRegistry"]
    rr["ResourceRegistry"]
    rtr["ResourceTemplateRegistry"]
    cr["CompletionRegistry"]
    ann -->|"processed at startup"| proc
    proc --> tr
    proc --> pr
    proc --> rr
    proc --> rtr
    proc -->|"both completion kinds"| cr
```

## Common conventions

- `ELEMENT_NAME = "<<element name>>"` is a sentinel default for `name()` on `Tool`, `Prompt`, `Resource`, `ResourceTemplate`, `PromptCompletion`, `ToolArg` and `PromptArg`. It means "use the method (or parameter) name".
- `Tool`, `ToolArg`, `Prompt` and `PromptArg` are documented as forks of the Quarkus MCP server extension's annotations; the Javadoc links to the Quarkiverse sources.
- Javadoc links target MCP specification revisions `2025-06-18` (primitives) and `2025-11-25` (`Meta`, `Icon`).

## Per-annotation details

### Tool and ToolArg

`Tool` attributes: `name` (default `ELEMENT_NAME`), `title`, `description` (both default `""`), and `annotations` of nested type `Tool.ToolAnnotations`. `ToolAnnotations` has `title`, `readOnlyHint` (false), `destructiveHint` (**true**), `idempotentHint` (false), `openWorldHint` (**true**) and `returnDirect` (false).

Non-obvious: the Javadoc on `annotations()` says its default value is ignored, so the hints are included in tool metadata only when `@ToolAnnotations` is declared explicitly. The defaults of `destructiveHint` and `openWorldHint` therefore apply only once it is declared. `ToolAnnotations` targets `ANNOTATION_TYPE` only and is used as a nested value.

`ToolArg` (`name`, `description`) is not `@Documented` and not meta-annotated. Its description is meant to flow into the tool's JSON schema.

### Prompt and PromptArg

`Prompt` has `name`, `title`, `description`. `PromptArg` has `name` and `description` and no Javadoc on the members.

### Resource

Attributes: `uri` (required, a concrete URI, not a template), `name`, `title`, `description`, `mimeType` (default `Resource.DEFAULT_MIME_TYPE` = `text/plain`), and since 2.2.0 `audience` (`Audience[]`, empty by default), `priority` (`double`, default `-1`) and `size` (`long`, default `-1`).

- `priority` must be between 0 and 1; `-1` means unspecified. Any other out-of-range value fails startup.
- `size` is in bytes before encoding. A negative value means unknown.

Per the Javadoc, the method may take parameters of type `io.micronaut.mcp.server.context.MicronautMcpTransportContext` and `io.modelcontextprotocol.spec.McpSchema.ReadResourceRequest`, and may return `String` (wrapped as text content using `mimeType()`) or `McpSchema.ReadResourceResult` (used as-is).

### ResourceTemplate

Same as `Resource` but `uriTemplate` (required) replaces `uri`, and there is no `size`. `priority` and `audience` follow the same rules. Parameter and return types are as for `Resource`; the Javadoc example shows a plain `String locale` parameter named after the template variable.

URI-template semantics documented on `uriTemplate()`:

- RFC 6570 syntax.
- Matched variables are percent-decoded with URI decoding, so `+` stays `+` and is not turned into a space.
- A simple variable such as `{title}` matches a single segment and rejects an encoded `/`. Use a reserved variable such as `{+title}` for values that may contain an encoded `/`.

### PromptCompletion and ResourceCompletion

`PromptCompletion.name()` is the prompt name the completion refers to (default: the method name). `ResourceCompletion.uri()` is required and identifies the resource. Both are handled by `CompletionRegistry`.

### Meta and Icon (since 2.2.0)

Both are repeatable through the container annotations `MetaEntries` and `Icons`. The server reads them with `getAnnotationValuesByType` (`micronaut-mcp-server-java-sdk/src/main/java/io/micronaut/mcp/server/registry/AbstractMcpMethodRegistry.java:527` for icons, `:548` for meta), and converts `Audience` to `McpSchema.Role` (`:576`, `:598`).

`Meta(key, value)`:
- The key is non-empty and follows the MCP metadata key grammar, with an optional reverse-DNS prefix and `/` (e.g. `com.example/category`). Prefixes whose second label is `modelcontextprotocol` or `mcp` are reserved by MCP.
- Repeating an identical key and value yields one entry. A malformed key or conflicting values for one key fail startup.
- The value is always a string. For numbers, booleans or objects the Javadoc says to define the primitive with a factory and set `_meta` there.

`Icon(src, mimeType, sizes, theme)`:
- `src` is an HTTPS URL or a `data:image/...` URI. HTTP is accepted (e.g. for local development). A blank value, another scheme, or a URL with a user name or password fails startup.
- `mimeType` is optional when it can be inferred from the URI. `sizes` is a string array such as `48x48` or `any`.
- `theme` is `light` or `dark` in lowercase, or empty for any theme. Anything else fails startup.

### Audience

Enum with `USER` and `ASSISTANT` (the model). It is accepted only by `Resource` and `ResourceTemplate`, not by `Tool` or `Prompt`.

## Not determined from the repository

The exact validation code paths for startup failures (priority range, icon scheme, meta key grammar) were not traced beyond the annotation Javadoc. The attribute-level rules above are as documented there.
