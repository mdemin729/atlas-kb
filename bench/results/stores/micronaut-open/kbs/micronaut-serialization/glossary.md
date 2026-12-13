---
title: Glossary
summary: Project-specific terms - serde, Serdeable, SerdeConfig, Encoder/Decoder, introspection, Sourcegen, TCK, cserde.
order: 70
sources:
  - AGENTS.md
  - serde-processor/AGENTS.md
  - serde-api/src/main/java/io/micronaut/serde/Serde.java
---

# Glossary

| Term | Meaning |
|---|---|
| serde | A combined `Serializer` + `Deserializer` (`io.micronaut.serde.Serde`) |
| `@Serdeable` | Annotation that opts a type into build-time serde support (`serde-api/.../annotation/Serdeable.java`) |
| `@SerdeImport` | Enables serialization of classes you cannot annotate |
| `@SerdeConfig` | Normalized annotation metadata that Jackson/JSON-B/BSON/XML annotations are mapped to |
| Encoder / Decoder | Format-neutral streaming write/read abstraction implemented per format |
| Bean introspection | Micronaut build-time reflection-free type metadata that runtime serdes use |
| Generated serde / cserde | Compile-time generated serializer/deserializer class (Sourcegen-based; "cserde" is the term used in `AGENTS.md`) |
| Runtime serde | Fallback serde built from introspections at runtime by `DefaultSerdeRegistry` |
| Sourcegen | Micronaut Sourcegen library used to model generated source |
| TCK | Technology Compatibility Kit; `serde-tck*` modules share tests, and Jakarta JSON-P/B TCKs verify spec compliance |
| Keys / `KeysProvider` | Support for custom key (map key) conversion (guide page "Custom Key Converters") |
