---
title: GraalVM and AOT plugins
summary: What io.micronaut.graalvm adds on top of GraalVM native-build-tools, and how io.micronaut.aot runs the Micronaut AOT CLI to produce optimized jars, runs, distributions, native binaries and Docker images.
order: 50
sources:
  - graalvm-plugin/build.gradle
  - graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java
  - minimal-plugin/src/main/java/io/micronaut/gradle/graalvm/NativeLambdaRuntime.java
  - aot-plugin/build.gradle
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/MicronautAotPlugin.java
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/AbstractMicronautAotCliTask.java
  - aot-plugin/src/main/java/io/micronaut/gradle/aot/AOTOptimizations.java
  - aot-plugin/src/templates/java/io/micronaut/gradle/aot/Versions.java
---

# GraalVM and AOT plugins

## graalvm-plugin (`io.micronaut.graalvm`)

`MicronautGraalPlugin` (`graalvm-plugin/src/main/java/io/micronaut/gradle/graalvm/MicronautGraalPlugin.java`) applies `org.graalvm.buildtools.gradle.NativeImagePlugin` (artifact `org.graalvm.buildtools:native-gradle-plugin`, version `graalvmPlugin` in `gradle/libs.versions.toml`) and layers Micronaut defaults on it:

| Concern | Behaviour |
|---|---|
| Annotation processing | When `io.micronaut.minimal.library` or `.minimal.application` is applied, adds `io.micronaut:micronaut-graal` to the annotation processor configuration of `main`, `test` and any source set registered through `micronaut.processing` |
| Resources | Every binary gets resource autodetection enabled, ignoring existing resource config files, restricted to project dependencies |
| Java ≥ supported version | Adds `-H:+SharedArenaSupport` when `GraalUtil.supportsSharedArenaSupport(javaVersion)` |
| Rich output | System property `io.micronaut.graalvm.rich.output` drives `richOutput` |
| Lambda | Creates `micronaut.nativeLambda` (`lambdaRuntime` default `API_GATEWAY_V1`). For runtime `LAMBDA_PROVIDED` without `io.micronaut.aws:micronaut-function-aws`, `nativeCompile`'s main class becomes the Lambda runtime class |
| Incremental native (experimental) | When `micronaut.incrementalNativeBuild` / Gradle property `graalvm.native.incremental` is true, creates a `libdependencies` binary whose layer holds `runtimeClasspath` jars and makes `main` use it, with a fixed list of `--initialize-at-run-time` Netty packages |
| Workaround | Creates `processResources` destination dirs eagerly (native-build-tools issue 175) |

`NativeLambdaRuntime` values and their main classes:

| Value | Main class |
|---|---|
| `API_GATEWAY_V1` | `io.micronaut.function.aws.runtime.MicronautLambdaRuntime` |
| `API_GATEWAY_V2` | `io.micronaut.function.aws.runtime.APIGatewayV2HTTPEventMicronautLambdaRuntime` |
| `ALB` | `io.micronaut.function.aws.runtime.ApplicationLoadBalancerMicronautLambdaRuntime` |

`MicronautGraalPlugin.applyGraalVMBuilderExportsOn(options)` is a public helper (not used internally) that adds `--add-exports` for internal GraalVM builder packages, for community modules that still use them.

## aot-plugin (`io.micronaut.aot`)

Micronaut AOT analyses an application at build time and generates classes that replace runtime work (environment deduction, service loading, YAML parsing, …). The plugin wires this into Gradle.

### Extension

`micronaut.aot` (`AOTExtension` extends `AOTOptimizations`). Defaults set in `MicronautAotPlugin.configureAotDefaults`:

| Property | Default |
|---|---|
| `version` | `Versions.AOT_VERSION`, generated from `micronaut-aot` in `gradle/libs.versions.toml` (currently `3.0.0`) |
| `cacheEnvironment`, `optimizeServiceLoading`, `convertYamlToJava`, `replaceLogbackXml`, `optimizeClassLoading`, `precomputeOperations`, `deduceEnvironment`, `optimizeNetty` | `false` |
| `targetPackage` | Package of the application main class, else `io.micronaut.aot.generated` |
| `possibleEnvironments`, `targetEnvironments`, `configurationProperties`, `environmentVariables`, `configFile` | unset |

### Configurations

| Configuration | Role |
|---|---|
| `aotOptimizerRuntimeClasspath` | `io.micronaut.aot:micronaut-aot-api`, `-std-optimizers`, `-cli` at `aot.version` |
| `aotPlugins` | User-declared extra optimizers |
| `aotApplication` | User-declared extra app deps for analysis |
| `aotApplicationClasspath` | The project itself + runtimeClasspath parents + `aotApplication` + `aotPlugins` |
| `optimizedRuntimeClasspath` | runtimeClasspath for `optimizedRun` (Test Resources adds its client here) |

### Task graph (per target runtime `JIT` and `NATIVE`)

```mermaid
flowchart LR
  ext["micronaut.aot"]
  write["writeJitAOTConfig<br/>build/generated/aot/jit.properties"]
  prep["prepareJitOptimizations<br/>(javaexec io.micronaut.aot.cli.Main)"]
  merge["mergeServiceFilesForOptimizedJitJar"]
  jar["jar"]
  opt["optimizedJitJar"]
  run["optimizedRun"]
  dist["optimized distribution<br/>createOptimizedStartScripts"]
  shadow["optimized shadow jar"]
  img["dockerImages.optimized"]
  ext --> write --> prep
  jar --> merge
  prep --> merge
  prep --> opt
  merge --> opt
  jar --> opt
  opt --> run
  opt --> dist
  opt --> shadow
  opt --> img
```

- `writeJitAOTConfig` / `writeNativeAOTConfig` (`MicronautAOTConfigWriterTask`) merge the user's `configFile` with DSL options into a properties file.
- `prepareJitOptimizations` / `prepareNativeOptimizations` (`MicronautAotOptimizerTask` → `AbstractMicronautAotCliTask.execute`) fork a JVM with main class `io.micronaut.aot.cli.Main` and args `--classpath`, `--runtime JIT|NATIVE`, `--package`, written to an `@argfile`. A non-zero exit fails with "AOT analysis failed". `debug=true` adds a JDWP agent on port 5005.
- `optimizedJitJar` / `optimizedNativeJar`: the main jar minus resources listed in the optimizer's resource filter and minus `META-INF/services`, plus generated classes and merged service files. `assemble` depends on both.
- `optimizedRun` (`JavaExec`) runs the optimized jar; registered when the `application` plugin is present.
- With `DistributionPlugin`: an `optimized` distribution with `createOptimizedStartScripts`.
- With Shadow: an optimized shadow jar (`AotShadowSupport`).
- With `MicronautDockerPlugin`: an `optimized` Docker image whose APP layer is `optimizedRunner{Jit,Native}Jar` (so tasks like `optimizedDockerBuild` and `optimizedDockerBuildNative` exist).
- With `NativeImagePlugin`: a GraalVM binary `optimized` (task `nativeOptimizedCompile`) using the optimized native jar plus runtime classpath, copying the `main` binary's configuration dirs. Both `main` and `optimized` get `--initialize-at-build-time=io.micronaut.context.ApplicationContextConfigurer$1`; `optimized` also gets `-H:-StrictImageHeap` for GraalVM 25. A placeholder configuration `nativeImageOptimizedClasspath` stops native-build-tools 1.1.12+ from adding the project jar a second time.
- `createAotSampleConfigurationFiles` runs `createAotJitSample` / `createAotNativeSample` to write sample configs to `build/generated/aot/samples/<runtime>`.

`MicronautAotPlugin.SERVICE_TYPES` lists the service interfaces optimized by default; the Test Resources plugin appends `io.micronaut.testresources.core.TestResourcesResolver` (see [Test Resources](test-resources.md)).
