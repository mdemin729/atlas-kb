---
title: API Gateway proxy (function-aws-api-proxy)
summary: How Micronaut controllers run inside Lambda behind API Gateway REST (payload v1), HTTP API (payload v2) and ALB by adapting each event type to micronaut-servlet's ServletHttpHandler.
order: 40
sources:
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyRequestEventFunction.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyEventHandler.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyServletRequest.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload1/ApiGatewayProxyServletResponse.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/payload2/APIGatewayV2HTTPEventServletRequest.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/alb/ApplicationLoadBalancerServletRequest.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/ApiGatewayServletRequest.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/ApiGatewayBinderRegistry.java
  - function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/security/MicronautLambdaAuthenticationFetcher.java
  - function-aws-api-proxy-test/src/main/java/io/micronaut/function/aws/proxy/test/AwsProxyHttpHandler.java
  - aws-apigateway/src/main/java/io/micronaut/aws/apigateway/AmazonApiGatewayUtils.java
---

# API Gateway proxy (function-aws-api-proxy)

`function-aws-api-proxy` lets an ordinary Micronaut HTTP application (controllers, filters, exception handlers) run as a single Lambda function fronted by Amazon API Gateway or an Application Load Balancer. It depends on `function-aws`, `io.micronaut.servlet:micronaut-servlet-core` and `com.amazonaws:aws-lambda-java-events` (`function-aws-api-proxy/build.gradle.kts`).

The key idea: each Lambda event format is treated as a "servlet container" request. The module implements `micronaut-servlet`'s `ServletHttpHandler<REQ, RES>` and `ServletExchange` for three native request/response pairs, so the whole Micronaut routing pipeline is reused unchanged.

## Supported event formats

| Format | Lambda handler class (set as Lambda handler) | `ServletHttpHandler` | Request / response adapters | Package |
|---|---|---|---|---|
| API Gateway REST API, payload v1 (`APIGatewayProxyRequestEvent` → `APIGatewayProxyResponseEvent`) | `ApiGatewayProxyRequestEventFunction` | `ApiGatewayProxyEventHandler` | `ApiGatewayProxyServletRequest`, `ApiGatewayProxyServletResponse` | `io.micronaut.function.aws.proxy.payload1` |
| API Gateway HTTP API, payload v2 (`APIGatewayV2HTTPEvent` → `APIGatewayV2HTTPResponse`) | `APIGatewayV2HTTPEventFunction` | `APIGatewayV2HTTPEventHandler` | `APIGatewayV2HTTPEventServletRequest`, `APIGatewayV2HTTPResponseServletResponse` | `...proxy.payload2` |
| Application Load Balancer (`ApplicationLoadBalancerRequestEvent` → `ApplicationLoadBalancerResponseEvent`) | `ApplicationLoadBalancerFunction` | `ApplicationLoadBalancerHandler` | `ApplicationLoadBalancerServletRequest`, `ApplicationLoadBalancerServletResponse` | `...proxy.alb` |

```mermaid
classDiagram
    class FunctionInitializer
    class ServletHttpHandler
    class ApiGatewayServletRequest {
        +getBodyBytes()
        +getCookies()
        +getNativeRequest()
    }
    class AbstractServletHttpResponse
    FunctionInitializer <|-- ApiGatewayProxyRequestEventFunction
    FunctionInitializer <|-- APIGatewayV2HTTPEventFunction
    FunctionInitializer <|-- ApplicationLoadBalancerFunction
    ServletHttpHandler <|-- ApiGatewayProxyEventHandler
    ServletHttpHandler <|-- APIGatewayV2HTTPEventHandler
    ServletHttpHandler <|-- ApplicationLoadBalancerHandler
    ApiGatewayServletRequest <|-- ApiGatewayProxyServletRequest
    ApiGatewayServletRequest <|-- APIGatewayV2HTTPEventServletRequest
    ApiGatewayServletRequest <|-- ApplicationLoadBalancerServletRequest
    AbstractServletHttpResponse <|-- ApiGatewayProxyServletResponse
    AbstractServletHttpResponse <|-- APIGatewayV2HTTPResponseServletResponse
    AbstractServletHttpResponse <|-- ApplicationLoadBalancerServletResponse
```

## Handler lifecycle

Using payload v1 as the example (`ApiGatewayProxyRequestEventFunction.java`):

1. The no-arg constructor (called by Lambda) goes through Micronaut's `FunctionInitializer`, which builds the context with `LambdaApplicationContextBuilder` (environments `function` + `lambda`, eager init).
2. It creates an `ApiGatewayProxyEventHandler` and registers a JVM shutdown hook that closes it.
3. `handleRequest(event, context)` calls `HandlerUtils.configureWithContext` (Lambda `Context` beans + MDC, see [Lambda handlers](lambda-handlers.md)) and then `httpHandler.exchange(event, new APIGatewayProxyResponseEvent()).getResponse().getNativeResponse()`.
4. `close()` removes the shutdown hook and either closes the whole context or only the handler, depending on `closeContext`.

The v2 and ALB functions follow the same pattern with their own types.

## Request translation

`ApiGatewayServletRequest` (`function-aws-api-proxy/src/main/java/io/micronaut/function/aws/proxy/ApiGatewayServletRequest.java:79`) is the shared base. It implements `MutableServletHttpRequest`, `ServletExchange`, `FullHttpRequest`, `ParsedBodyHolder` and `ServerHttpRequest`.

| Concern | Behaviour |
|---|---|
| URI | `buildUri(path, queryParameters, multiQueryParameters)`; multi-value query parameters win over single-value when both are present; a null path becomes `/` |
| Method | `HttpMethod.valueOf(...)`, falling back to `HttpMethod.CUSTOM` for unknown verbs |
| Body | Decoded from Base64 when the event's `isBase64Encoded` flag is true, else read with the request charset; empty body raises `EmptyBodyException`. The parsed body is memoised and built through `BodyBuilder` |
| Headers | v1 and ALB merge `headers` and `multiValueHeaders`; v2 uses `headers` plus the separate `cookies` list mapped to a `Cookie` header |
| Query parameters | v2 has only single-value `queryStringParameters`; comma-separated values are split (`transformCommaSeparatedValue`) |
| Cookies | Lazily built `AwsCookies` from headers |
| Path for v2 | `requestContext.http.path` and `requestContext.http.method` |

### Binding native events in controllers
`APIGatewayProxyRequestEventBinder` (and the v2/ALB equivalents) are `TypedRequestArgumentBinder`s, so a controller method can declare a parameter of type `APIGatewayProxyRequestEvent` (or `APIGatewayV2HTTPEvent`, `ApplicationLoadBalancerRequestEvent`) and receive the raw event. `ApiGatewayBinderRegistry` replaces `DefaultRequestBinderRegistry` with the servlet binder registry.

## Response translation

Response adapters collapse Micronaut headers into both single-value and multi-value maps (`MapCollapseUtils`). If the response `Content-Type` is binary according to `BinaryTypeConfiguration` (from `micronaut-function`), the body is Base64-encoded and `isBase64Encoded=true`; otherwise it is written as a string in the response charset (`ApiGatewayProxyServletResponse.java:44-63`).

## Authentication from API Gateway authorizers

When `io.micronaut.security:micronaut-security` is on the classpath, `MicronautLambdaAuthenticationFetcher` (`@Experimental`) builds an `Authentication`:

- payload v2: from `requestContext.authorizer.jwt.claims`, using `sub` as the name;
- payload v1: from `requestContext.authorizer` — either a top-level `sub` or a nested `claims` map;
- fallback: header `x-amzn-oidc-identity` (set by ALB OIDC authentication) as the user name with no attributes.

## Supporting modules

### function-aws-api-proxy-test
Provides an embedded server for tests: `EmbeddedServerFactory` starts a JDK `com.sun.net.httpserver` server whose `AwsProxyHttpHandler` converts each real HTTP request into an `APIGatewayV2HTTPEvent`, calls `APIGatewayV2HTTPEventFunction.handleRequest` with a mock Lambda `Context` (`MockContextProvider`), and writes the response back, decoding Base64 bodies. This allows `@MicronautTest` HTTP-client tests against the Lambda handler.

### aws-apigateway
Small helpers usable from any module:

- `StageResolver<T>` with `APIGatewayProxyRequestEventStageResolver` (reads `requestContext.stage`) and `HttpRequestStageResolver`.
- `AmazonApiGatewayUtils.isAmazonApiGatewayHost(host)` checks the default `https://{id}.execute-api.{region}.amazonaws.com` host format.

## Verification

The HTTP server TCK from Micronaut core is run against each format by `test-suite-http-server-tck-function-aws-api-gateway-proxy-payloadv1`, `-payloadv2`, `-alb` and `test-suite-http-server-tck-function-aws-api-proxy-test` (convention plugin `buildSrc/src/main/groovy/io.micronaut.build.internal.aws.http-server-tck-module.gradle`).

## Related pages

- [Custom runtime](custom-runtime.md) wraps these functions in a Runtime API loop.
- [Flows](../flows.md#http-request-through-api-gateway) for the full sequence.
