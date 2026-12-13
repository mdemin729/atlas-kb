---
title: Cross-part flows
summary: Sequence diagrams for scenarios that cross part boundaries — a request on Netty or a servlet runtime, a secured and validated JSON request, session login, an outbound Reactor client call with token propagation, and compile time.
order: 40
sources:
  - micronaut-core/flows.md
  - micronaut-core/components/http-server.md
  - micronaut-servlet/flows.md
  - micronaut-servlet/architecture.md
  - micronaut-session/components/http-session-filter.md
  - micronaut-session/components/binding-and-integrations.md
  - micronaut-security/flows.md
  - micronaut-security/components/security-core.md
  - micronaut-security/components/session-and-csrf.md
  - micronaut-serialization/flows.md
  - micronaut-validation/flows.md
  - micronaut-validation/components/method-validation-and-http.md
  - micronaut-reactor/flows.md
---

# Cross-part flows

Each flow below combines steps that the source knowledge bases describe separately. Each part's internals stay on the part's own page and are only summarised here. Where a step joins two parts and neither source states the join explicitly, the walkthrough marks it as inferred.

## 1. One request, two possible transports

The transport is chosen by which server module is on the classpath. Netty is core's default. A micronaut-servlet runtime replaces it ([micronaut-servlet › Architecture](../micronaut-servlet/architecture.md)). Both transports end in core's transport-neutral `RequestLifecycle`, which is why the filters, controllers and exception handlers from the other parts behave the same on both.

```mermaid
sequenceDiagram
    participant c as HTTP client
    participant netty as Netty RoutingInBoundHandler (core)
    participant cont as Servlet container (Jetty, Tomcat, Undertow, JDK, POJA)
    participant sh as ServletHttpHandler (servlet)
    participant rl as RequestLifecycle (core)
    participant app as Filters, route, controller
    alt Netty transport (core default)
        c->>netty: request
        netty->>netty: NettyLoopbackHostCheck, publish HttpRequestReceivedEvent
        netty->>rl: NettyRequestLifecycle normalFlow
    else servlet transport (micronaut-servlet)
        c->>cont: request
        cont->>sh: DefaultMicronautServlet service or POJA exchange
        sh->>sh: createExchange, publish HttpRequestReceivedEvent
        sh->>rl: ServletRequestLifecycle handleNormal
    end
    rl->>app: pre-matching filters, route match, route filters, execute
    app-->>rl: HttpResponse or error
    rl->>rl: error routes, ExceptionHandler beans, default error
    rl-->>c: encoded response through the transport
```

Walkthrough:

- Netty path: [micronaut-core › Runtime flows](../micronaut-core/flows.md#2-http-request-through-the-netty-server). Servlet path, including async vs. blocking writes: [micronaut-servlet › Runtime flows](../micronaut-servlet/flows.md#http-request-through-a-servlet-container).
- Core runs the 5.3.0 loopback host check in the Netty pipeline (`NettyLoopbackHostCheck`). The JDK runtime's `ServletApiHttpHandler` "validates Host". Whether the other servlet runtimes apply core's `LoopbackHostCheck` is not determined from the sources. Note also that servlet 6.2.3 builds against core 5.2.22, which predates 5.3.0 ([Cross-cutting › Version alignment](cross-cutting.md#version-alignment)).
- On servlet runtimes, a WebSocket handshake first goes through the same lifecycle. Only then does `JakartaWebSocketUpgrader` call `upgradeHttpToWebSocket`, so a filter (for example a security filter) can still answer 401 ([micronaut-servlet › Runtime flows](../micronaut-servlet/flows.md#websocket-handshake)).

## 2. A secured, session-aware, validated JSON request

What happens inside `RequestLifecycle` when an application has micronaut-session, micronaut-security (session mode), micronaut-serialization and micronaut-validation on the classpath.

```mermaid
sequenceDiagram
    participant c as Browser
    participant rl as RequestLifecycle (core)
    participant sf as HttpSessionFilter (session)
    participant store as SessionStore (session)
    participant sec as SecurityFilter (security)
    participant json as JsonMapper bean (serialization)
    participant val as ValidatingInterceptor (validation)
    participant ctrl as Controller
    c->>rl: POST /books with SESSION cookie and JSON body
    rl->>sf: request filter, phase SESSION
    sf->>store: findSession(id)
    store-->>sf: Session put in request attribute micronaut.SESSION
    rl->>sec: request filter, phase SECURITY
    sec->>sec: SessionAuthenticationFetcher reads Authentication from the session
    sec->>sec: SecurityRule beans, first non-UNKNOWN decides
    alt rejected
        sec-->>c: 401 or 403 via AuthorizationException handler
    else allowed
        rl->>json: bind Body argument, deserialize Book
        rl->>val: invoke advised controller method
        alt constraint violated
            val-->>rl: ConstraintViolationException
            rl-->>c: 400 from ConstraintExceptionHandler
        else valid
            val->>ctrl: proceed
            ctrl-->>rl: result
            rl->>json: serialize response body
            rl->>sf: response filter saves session if new or modified, encodes ID
            sf-->>c: 200 with Set-Cookie SESSION when needed
        end
    end
```

Walkthrough:

- **Session load.** The session filter's request phase never creates a session. It only loads one by the ID resolved from the cookie or header ([micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md)).
- **Order of the two filters (inferred).** `SessionAuthenticationFetcher` "reads the `Session` that `HttpSessionFilter` attached to the request" ([micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md)). So `ServerFilterPhase.SESSION` must run before `ServerFilterPhase.SECURITY`. The numeric phase values are not given in any source.
- **Authorization.** Fetchers run in order: X.509 (-200), session (-100), token (0), Basic. Then come the rules: IP patterns, `@Secured`, intercept-URL map, sensitive endpoints ([micronaut-security › Core module](../micronaut-security/components/security-core.md#securityfilter)). With a bearer JWT instead of a session, see [micronaut-security › Runtime flows](../micronaut-security/flows.md#1-authorizing-a-request-carrying-a-bearer-jwt).
- **Body binding (partly inferred).** Serialization says applications use its `ObjectMapper` "implicitly through Micronaut HTTP body handling", and its `JacksonJsonMapper` is the `@Primary` `JsonMapper` ([micronaut-serialization › Architecture](../micronaut-serialization/architecture.md)). Core places JSON binding in its HTTP server stack ([micronaut-core › HTTP server](../micronaut-core/components/http-server.md)). Exactly which core class calls the mapper is not traced in either source. Serializer internals: [micronaut-serialization › Runtime flows](../micronaut-serialization/flows.md).
- **Validation.** The validation processor marks methods with constrained parameters. `ValidatingInterceptor` validates before `proceed()`, and `ConstraintExceptionHandler` produces the 400 through the application's `ErrorResponseProcessor` ([micronaut-validation › Runtime flows](../micronaut-validation/flows.md#2-advised-controller-method-with-an-invalid-argument)). How micronaut-inject turns the `@RequiresValidation` marker into advice "is defined in micronaut-core and not visible" in the validation repository.
- **CSRF.** If `micronaut-security-csrf` is present, `CsrfFilter` also checks form posts (`application/x-www-form-urlencoded`, `multipart/form-data`). JSON requests like this one are not checked by default ([micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md#csrffilter-behaviour)).

## 3. Session-based login (`POST /login`, `micronaut.security.authentication=session`)

```mermaid
sequenceDiagram
    participant b as Browser
    participant sf as HttpSessionFilter (session)
    participant login as LoginController (security)
    participant auth as Authenticator (security)
    participant slh as SessionLoginHandler (security-session)
    participant store as SessionStore (session)
    participant ev as ApplicationEventPublisher
    b->>sf: POST /login username and password
    sf->>sf: resolve existing session ID if any
    sf->>login: continue chain
    login->>auth: authenticate credentials
    auth-->>login: AuthenticationResponse success
    login->>ev: LoginSuccessfulEvent
    login->>slh: loginSuccess(authentication, request)
    slh->>store: create new session, invalidate previous one
    slh->>slh: store Authentication under SecurityFilter.AUTHENTICATION via SessionPopulator beans
    slh-->>sf: redirect to login-success URL
    sf->>store: save new session
    store->>ev: SessionCreatedEvent
    sf-->>b: redirect with Set-Cookie SESSION
```

Walkthrough:

- Security owns the login logic and the session-fixation defence (a new session, with the old one invalidated). Session owns storage, the ID cookie and the lifecycle events ([micronaut-security › Session and CSRF](../micronaut-security/components/session-and-csrf.md), [micronaut-session › Session core and store](../micronaut-session/components/session-core.md)).
- **Saving and cookie writing (inferred).** The session filter's response phase saves any session that `isNew()` and encodes its ID ([micronaut-session › HTTP session filter](../micronaut-session/components/http-session-filter.md#response-phase-filterresponse-line-133)). Security does not say whether `SessionLoginHandler` saves through `SessionStore` directly or relies on that response phase. The diagram assumes the latter. `SessionCreatedEvent` is published "on first save".
- With micronaut-security-csrf, `CsrfSessionPopulator` also writes a CSRF token into the new session.
- Logout (`SessionLogoutHandler`) removes the `Authentication`, deletes the session from the `SessionStore` and expires the ID. In the in-memory store, a delete publishes `SessionDeletedEvent`.

## 4. Outbound call with a Reactor client and token propagation

```mermaid
sequenceDiagram
    participant svc as Application bean on a server request
    participant rc as ReactorHttpClient bridge (reactor)
    participant hc as Micronaut StreamingHttpClient (core)
    participant tp as TokenPropagationHttpClientFilter (security)
    participant cc as ClientCredentialsHttpClientFilter (security-oauth2)
    participant down as Downstream service
    svc->>rc: retrieve(request)
    rc->>hc: retrieve(request)
    hc->>tp: client filter
    tp->>tp: copy token validated on the current server request
    hc->>cc: client filter
    opt client credentials configured for this service
        cc->>cc: obtain cached client_credentials token
    end
    hc->>down: HTTP request with Authorization Bearer
    down-->>hc: response
    hc-->>rc: Publisher
    rc-->>svc: Mono.from(publisher)
```

Walkthrough:

- The Reactor client only adapts types. Transport, load balancing and client filters all belong to core's client ([micronaut-reactor › Runtime flows](../micronaut-reactor/flows.md#3-injecting-and-calling-a-reactor-http-client), [micronaut-core › Runtime flows](../micronaut-core/flows.md#3-declarative-client-call)).
- The security filters act on any Micronaut client call that matches their service/URI patterns ([micronaut-security › Runtime flows](../micronaut-security/flows.md#5-outbound-token-propagation-and-client-credentials)).
- **Context propagation (inferred).** Token propagation needs the security context of the *current server request*. micronaut-reactor's hooks keep `PropagatedContext` across Reactor thread switches ([micronaut-reactor › Runtime flows](../micronaut-reactor/flows.md#2-propagatedcontext-crossing-a-thread-boundary)). That suggests the hooks are what keeps the server request visible when the call is made from a Reactor pipeline on another thread. No source documents this pairing explicitly.

## 5. Compile time: assembling one application from several processors

```mermaid
sequenceDiagram
    participant dev as Application build
    participant mc as Micronaut compiler (core inject-java, KSP, Groovy, Python)
    participant serp as micronaut-serde-processor
    participant valp as micronaut-validation-processor
    participant secp as micronaut-security-processor
    participant srvp as micronaut-servlet-processor
    participant out as Generated classes
    dev->>mc: compile annotated sources
    mc->>secp: AnnotationMapper, jakarta.annotation.security to Secured
    mc->>serp: annotation mappers, Jackson JSON-B BSON JAXB to SerdeConfig
    mc->>valp: ValidationAnnotationRemapper makes constraints Inherited
    mc->>serp: SerdeAnnotationVisitor and SerdeSourceGenVisitor
    mc->>valp: ValidationVisitor and IntrospectedValidationIndexesVisitor
    mc->>srvp: visitors for WebServlet, WebFilter, ServerEndpoint
    mc->>out: bean definitions, introspections, generated serdes, META-INF/micronaut entries
```

Walkthrough:

- Every part's processor is loaded by core's compiler through `META-INF/services` registrations of `TypeElementVisitor`, `AnnotationMapper`, `AnnotationRemapper` or `AnnotationTransformer` ([micronaut-core › Annotation processing](../micronaut-core/components/annotation-processing.md), [micronaut-serialization › Runtime flows](../micronaut-serialization/flows.md#1-compile-time-from-serdeable-to-generated-serdes), [micronaut-validation › Runtime flows](../micronaut-validation/flows.md#1-compile-time-marking-elements-for-validation), [micronaut-servlet › WebSocket and annotation processing](../micronaut-servlet/components/websocket.md), [micronaut-security › Supporting modules](../micronaut-security/components/supporting-modules.md)).
- Serialization and validation both rely on **bean introspections** that core writes. `@Serdeable` is meta-annotated `@Introspected`, and the validation visitor adds `@Introspected(indexed = ...)`. At run time, both look up introspections instead of using reflection.
- The order between processors from different parts is not stated in the sources beyond each part's own visitor positions (for example `SerdeSourceGenVisitor` at `POSITION + 50`). The diagram's order is illustrative.
- At run time, core reads the generated `BeanDefinitionReference` entries and filters them by `@Requires`. This is how optional integrations, such as validation's HTTP 400 handler or session's binders, appear only when their counterparts are on the classpath ([micronaut-core › Runtime flows](../micronaut-core/flows.md#1-from-annotated-class-to-running-application)).
