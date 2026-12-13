---
title: Runtime context (inject, aop, context)
summary: The bean container (BeanContext/ApplicationContext), AOP interceptors, Micronaut.run bootstrap, scheduling and logging modules.
order: 30
sources:
  - inject/src/main/java/io/micronaut/context/ApplicationContext.java
  - context/src/main/java/io/micronaut/runtime/Micronaut.java
  - aop/src/main/java/io/micronaut/aop/Interceptor.java
  - context/build.gradle.kts
  - retry/src/main/java/io/micronaut/retry/RetryOperations.java
---

# Runtime context (inject, aop, context)

## Modules

| Module | Packages | Contents |
|---|---|---|
| `inject` | `io.micronaut.context`, `io.micronaut.inject.*` | `BeanContext`, `ApplicationContext`, `ApplicationContextBuilder`, `DefaultBeanContext`, `Environment`/property sources, qualifiers, annotation metadata, bean introspection |
| `aop` | `io.micronaut.aop` | `Interceptor`, `MethodInterceptor`, `MethodInvocationContext`, `InterceptorKind`, `@Around`, `@Introduction`, `@Adapter`, `InterceptorRegistry` |
| `context` | `io.micronaut.runtime`, `io.micronaut.scheduling`, `io.micronaut.logging` | `Micronaut` entry point, `EmbeddedApplication`, `TaskScheduler`, `TaskExecutors`, `LoomSupport`, `LoggingSystem` |
| `retry` | `io.micronaut.retry` | Programmatic retry and circuit breaker (`RetryOperations`, `CircuitBreakerOperations`, registries, named policies) |
| `discovery-core` | `io.micronaut.discovery`, `io.micronaut.health` | `DiscoveryClient`, `ServiceInstance`, `HeartbeatTask`, `HealthStatus` (SPI; concrete discovery clients live in other repos) |

## Entry point

`io.micronaut.runtime.Micronaut` offers `build(String...)` and `run(...)` overloads (`context/src/main/java/io/micronaut/runtime/Micronaut.java:634-666`) that create an `ApplicationContext` and start any `EmbeddedApplication` bean (e.g. the Netty server).

## Behaviour worth knowing

- Environment configuration comes from property sources and `ApplicationContextConfigurer`; `inject` loads YAML via optional `snakeyaml` (`compileOnly`).
- Many classes load via `ServiceLoader` (SERVICE_LOADING allowances in the `noReflection` block of `inject/build.gradle.kts`).
- `context` depends on `inject` and `aop` as `api` and on `core-reactive` as `compileOnly` (`context/build.gradle.kts`).
- `scheduling.LoomSupport` supports virtual-thread executors.
