---
title: Micronaut Discovery Client
summary: Micronaut library that registers apps with and discovers services from Consul or Eureka, and loads distributed configuration from Consul KV, HashiCorp Vault and Spring Cloud Config Server.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - discovery-client/build.gradle
---

# Micronaut Discovery Client

`micronaut-discovery-client` (Maven `io.micronaut.discovery:micronaut-discovery-client`, version 5.2.0 at this commit) is a Micronaut framework module. It connects Micronaut applications to **service discovery** and **distributed configuration** systems. When an application adds it as a dependency and sets `consul.client.*` or `eureka.client.*`, the app registers itself with HashiCorp Consul or Netflix Eureka at startup. It then keeps the registration healthy with heartbeats and deregisters on shutdown. It can also resolve other services by id for Micronaut's `@Client(id = "...")` load balancing.

For configuration, the module implements `micronaut.config.import` handlers for `consul://`, `vault://` and `springcloud://` URIs. These load property sources from Consul KV, HashiCorp Vault (KV v1/v2) and a Spring Cloud Config Server. It also keeps the older bootstrap `ConfigurationClient` path, which is deprecated and logs warnings. An optional Consul KV watcher uses blocking queries to push live changes into the environment as `RefreshEvent`s.

The repository holds one library module, `discovery-client`, plus a BOM and several test and doc-sample projects. It is built with Gradle on JDK 25 and is written in Java with Micronaut's compile-time declarative HTTP clients, Reactor and `@Retryable`, so it is GraalVM native-image friendly. It supports either Jackson Databind or Micronaut Serde for JSON. Tests use Spock and JUnit 5 with Testcontainers (Consul, Vault).

## Context

```mermaid
flowchart LR
    app["Micronaut application"]
    lib["micronaut-discovery-client"]
    consul["Consul agent<br/>/v1 API"]
    eureka["Eureka server<br/>/eureka API"]
    vault["HashiCorp Vault"]
    scc["Spring Cloud Config Server"]

    app -->|"classpath dependency"| lib
    lib -->|"register, heartbeat, discover, KV, watch"| consul
    lib -->|"register, heartbeat, discover"| eureka
    lib -->|"read secrets (vault://)"| vault
    lib -->|"read config (springcloud://)"| scc
```

## Pages

- [Architecture](architecture.md): C4-style view of the single library module, its provider packages (Consul, Eureka, Vault, Spring Cloud Config), how they plug into Micronaut, and the key design decisions.
- [Interfaces](interfaces.md): Everything that crosses the repository boundary. Covers the published Maven artifacts and config-import URI schemes, plus the Consul, Eureka, Vault and Spring Cloud Config HTTP endpoints, packages and configuration it consumes.
- [Service discovery and registration (shared base)](components/service-discovery.md): Provider-neutral base classes covering discovery server configuration, server instance lists, DNS TXT lookup, and the register/deregister template.
- [Consul](components/consul.md): The declarative /v1 HTTP client, ACL token filter, auto registration with TTL or HTTP checks, service lookup, health indicator, and the blocking-query KV watcher.
- [Eureka](components/eureka.md): The REST client under /eureka, instance-info registration, heartbeat and status updates, service lookup, and the health indicator.
- [Distributed configuration](components/distributed-configuration.md): `consul://`, `vault://` and `springcloud://` importers, the importer child context, Vault/Spring Cloud clients, and the deprecated bootstrap `ConfigurationClient` path.
- [Runtime flows](flows.md): Sequence diagrams for config import, Consul registration and heartbeat, service lookup by id, and KV watch refresh.
- [Development](development.md): Gradle modules and convention plugins, Testcontainers tests, GraalVM native and Python doc tests, and the GitHub Actions release pipeline.
- [Glossary](glossary.md): Project-specific terms such as config import, bootstrap client, native/file formats, TTL check, blocking query and service id.
