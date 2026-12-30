# Run On QA Report

Date: 2026-10-14

## Milestone #8 live integration assessment

The live integrated test matrix could not be executed on this machine because the required persistence, queue, and Docker services were unavailable. The executor implementation and deterministic tests were updated, but no live container result is claimed.

| Check | Actual result | Evidence |
|---|---|---|
| Frontend availability | Passed | `http://localhost:3000` accepted TCP connections |
| Backend API availability | Blocked | `http://localhost:5000` was not listening |
| MongoDB Atlas DNS | Passed | Configured Atlas hostnames resolved without exposing URI values |
| MongoDB Atlas TCP access | Blocked | Atlas port `27017` was unreachable from this machine |
| Redis TCP access | Blocked | Configured Upstash Redis endpoint was unreachable |
| Docker CLI, daemon, and execution images | Blocked | `docker` was not installed; daemon/images could not be inspected or built |
| NVIDIA NIM DNS and HTTPS | Passed | `integrate.api.nvidia.com` resolved and `/v1/models` returned HTTP 200 |
| Real executor without Docker | Passed as blocked | Returned `DOCKER_UNAVAILABLE`, status `503`, and `infrastructure=true`; no host fallback |
| Authenticated API workflow | Not run | Requires a started backend and reachable MongoDB |
| Queue-backed execution workflow | Not run | Requires reachable MongoDB, Redis, and worker startup |
| AI diagnosis workflow | Not run | Endpoint was reachable, but no failed execution could be created |

The configured environment metadata was checked without printing secret values. The backend is configured to connect to MongoDB before listening, then creates a BullMQ worker using Redis. The frontend is served on port `3000` and targets the backend on port `5000` by default.

The executor now invokes Docker for every language and never falls back to host execution. It builds a per-execution command with `--network none`, memory/CPU/PID limits, `--cap-drop ALL`, `no-new-privileges`, a read-only root filesystem, a bounded writable `/tmp` tmpfs, UID/GID `1000:1000`, and `--rm`. Source is mounted only from the validated per-execution temporary directory. Docker unavailability is returned as a structured `503` infrastructure error.

## Automated checks

| Area | Result | Evidence |
|---|---|---|
| Docker command isolation controls for all languages | Passed with deterministic mocks | `backend/test/qa.test.js` |
| Mocked successful execution for Python, Java, C++, and JavaScript | Passed | `backend/test/qa.test.js` |
| Runtime failure and stderr capture | Passed with deterministic mock | `backend/test/qa.test.js` |
| Compilation failure and stderr capture | Passed with deterministic mock | `backend/test/qa.test.js` |
| Execution timeout and process termination | Passed with deterministic mock | `backend/test/qa.test.js` |
| One-megabyte output truncation | Passed | `backend/test/qa.test.js` |
| Temporary execution cleanup | Passed | `backend/test/qa.test.js` |
| Docker unavailable error | Passed with deterministic mock | `backend/test/qa.test.js` |
| Invalid execution path | Passed | `backend/test/qa.test.js` |
| Invalid input and blocked unsafe code | Passed | `backend/test/qa.test.js` |
| Agent maximum steps | Passed at exactly 5 | `backend/test/qa.test.js` |
| Agent tool failure handling | Passed without crash | `backend/test/qa.test.js` |
| Frontend typecheck | Passed | `npm run typecheck` |
| Backend typecheck | Passed | `npm run typecheck` |
| Frontend production build | Passed | `npm run build` |
| Backend syntax checks | Passed | `node --check` on changed modules |

## Manual scenarios

Scenarios A-C and F-G require a running MongoDB, Redis, worker, and configured user/AI credentials. A local backend start was attempted, but the API did not become reachable at `/api/health`, so those flows were not claimed as live-tested. The code paths are covered by build checks and the deterministic execution/agent tests, but a full authenticated run should be performed before deployment.

Scenario D and Scenario E are covered locally: the agent stops at `max_steps` after five steps, and a tool exception is recorded in the trace without crashing the session.

## Security checks

- Code and stdin size limits are enforced.
- Blocked process, filesystem, shell, eval, and network patterns now return HTTP 400 instead of merely warning.
- Execution processes are terminated on timeout.
- Output is capped at 1 MB by the execution runner.
- Execution, debug-session, tool, and agent routes require authentication.
- AI calls use the existing five-per-15-minute user limiter.
- Cross-user access is guarded by `userId` filters on execution and session lookups.

## Dependency audit

`npm audit --json` reported vulnerabilities in the current dependency trees, including direct packages such as `tar`, `mongoose`, `morgan`, `bullmq`, and `uuid`, plus transitive development dependencies. Fixes are available, but several require major-version changes. No blind upgrade was applied; these should be reviewed and upgraded in a dependency-focused change.

Browserslist data was refreshed with `update-browserslist-db`.

## Visual QA

Captured public login surface:

- [login.png](screenshots/login.png)

Authenticated editor, agent, verification, and session-history screenshots require a configured backend account and were not fabricated.

## Milestone #10 infrastructure and live integration

Date: 2026-10-14

| Check | Actual result | Evidence |
|---|---|---|
| Execution images | Passed | `runforge-python:latest`, `runforge-java:latest`, `runforge-cpp:latest`, and `runforge-javascript:latest` built successfully |
| Local MongoDB | Passed | `runforge-milestone10-mongo`, loopback port `27018`, Mongo ping returned `1` |
| Local Redis | Passed | `runforge-milestone10-redis`, loopback port `6380`, Redis returned `PONG` |
| Backend and worker | Passed | Mongo connected, API listened on `5000`, Redis ready, worker listening |
| Frontend | Passed | Vite served on `http://127.0.0.1:3000`, HTTP `200` |
| Auth and protected API | Passed | Registration `201`, protected history/stats `200`, unauthenticated access `401` |
| Live queued execution | Passed | Python failure persisted as `failed`, exit code `1`, stored error present |
| Docker execution matrix | Passed | All four languages: success, stdin, compile error, runtime error, timeout, 1 MiB output cap, cleanup |
| Sandbox behavior | Passed | UID `1000`, network blocked, root write rejected, `/tmp` write allowed |
| Backend QA | Passed | 12/12 tests |
| Backend/frontend validation | Passed | Backend typecheck, frontend typecheck, frontend production build, syntax checks, and `git diff --check` |
| NVIDIA model catalog | Passed | Authenticated `/v1/models` returned HTTP `200` |
| NVIDIA diagnosis | Blocked | Retired default model returned HTTP `410`; after updating the default to `deepseek-ai/deepseek-coder-6.7b-instruct`, inference returned HTTP `403 Authorization failed` |

Milestone #10 found and fixed three live defects: invalid Docker `--mount` syntax, missing interactive stdin, and timed-out containers surviving after the Docker CLI was killed. The Redis configuration was also corrected to distinguish `redis://` from TLS-only `rediss://` URLs. The default NVIDIA model was updated from the retired `openai/gpt-oss-120b` model, but the current credential is not authorized for the available replacement, so AI diagnosis, patch application, agent workflow, and authenticated debug-session UI persistence remain unverified.

## Milestone #10 close-out validation

Date: 2026-10-15

| Check | Actual result | Evidence |
|---|---|---|
| NVIDIA configuration loading | Passed | `backend/.env` contains a present, 70-character, non-whitespace-padded `NVIDIA_API_KEY`; API and worker both load `.env` before importing `aiService` |
| NVIDIA model retirement diagnosis | Fixed | One bounded request initially returned HTTP `410` because active `AI_MODEL` was `openai/gpt-oss-120b`; active local configuration was changed to `deepseek-ai/deepseek-coder-6.7b-instruct` |
| NVIDIA inference authorization | Blocked externally | One bounded request to `https://integrate.api.nvidia.com/v1/chat/completions` with the replacement model returned HTTP `403 Authorization failed`; the credential needs NVIDIA authorization for that model/API |
| Docker CLI | Passed | `docker --version` returned `29.8.2` |
| Docker daemon | Blocked | `docker version` and `docker info` could not connect to `dockerDesktopLinuxEngine`; Docker Desktop Linux engine is not running |
| Docker image tags and cleanup | Blocked | Image listing and real success/timeout cleanup checks could not run while the daemon was unavailable |
| Browser debug-session persistence | Blocked | Ports `27017`, `27018`, `6379`, `6380`, `5000`, and `3000` were all unreachable; required database, Redis, API, and frontend services were not running |

The remaining user action is to start Docker Desktop and provide an NVIDIA credential with access to `deepseek-ai/deepseek-coder-6.7b-instruct` (or set `AI_MODEL` to a model enabled for that credential). No AI response, browser persistence result, or Docker cleanup result is claimed without live evidence.

## Milestone #11 security and dependency audit

Date: 2026-10-15

### Findings and remediation

| Finding | Severity / scope | Confirmed impact | Remediation or disposition | Remaining risk |
|---|---|---|---|---|
| Axios advisories | High and moderate; direct production dependency in backend and frontend | Affected HTTP-client request construction and redirect/prototype-pollution paths | Updated Axios to `1.20.0` in both manifests and lockfiles; backend and frontend validation passed | None identified in the resolved version |
| Mongoose prototype pollution advisory | Moderate; direct backend production dependency | Could affect unsafe update-path casting | Updated Mongoose to `8.24.5`; backend tests and typecheck passed | None identified in the resolved version |
| Morgan log-injection advisories | Moderate; direct backend production dependency | Untrusted request metadata could forge log records | Updated Morgan to `1.12.1` | None identified in the resolved version |
| Express dependency chain advisories | Critical/high/moderate transitive production paths | Proxy/address parsing and request parsing risks | Updated Express to `4.22.3` and ran non-forcing `npm audit fix`; backend production audit now reports 0 vulnerabilities | Keep Express 4 pinned until an Express 5 migration is separately tested |
| `tar` extraction vulnerabilities | Critical; direct backend startup dependency | Crafted JDK archive entries could overwrite or escape extraction paths | Updated `tar` to `7.5.22`; `start.js` extraction API compatibility check passed | Real archive extraction was not run because Docker/live infrastructure was unavailable |
| `uuid` bounds-check advisory | Moderate; direct backend dependency and BullMQ transitive path | Unsafe buffer-based UUID APIs could be affected | Updated direct `uuid` to `11.1.1` and BullMQ to `5.81.5`; runtime `v4()` check passed | No affected buffer API is used by the application |
| `nodemon` / `chokidar` / `braces` | High; development-only backend dependency | Development process could be exhausted by crafted patterns | Deferred; npm's proposed fix is a breaking downgrade to `nodemon@1.14.10`, and production does not load nodemon | Do not expose the dev watcher to untrusted input |
| Monaco / DOMPurify | Moderate/low; frontend production bundle transitive path | DOM sanitization bypasses may affect Monaco's internal HTML handling | Audited and retained because current Monaco resolves `dompurify@3.4.15`; no non-breaking fixed version is available from npm | Revisit when Monaco publishes a fixed dependency; avoid unsafe HTML configuration |
| React Router advisories | Moderate; frontend production dependency | Open redirect and SSR hydration issues require affected patterns | Deferred; npm requires `react-router-dom@7.18.4`, a breaking major upgrade | Current app does not use SSR hydration; review before adding SSR or untrusted redirect targets |
| Vite/Tailwind/esbuild/PostCSS advisories | Moderate/high; frontend development/build dependencies | Development-server or parser denial-of-service risks | Deferred; fixes require major Vite/Tailwind upgrades | Do not expose the Vite dev server publicly |
| Output cap used character count | Confirmed sandbox defect | Multibyte stdout/stderr could exceed the intended 1 MiB byte limit | Changed truncation to UTF-8 byte accounting and added a Unicode regression test | Partial UTF-8 code points are safely discarded at the cap |
| Authorization and tool access review | No confirmed bypass | Execution, snippet, and debug-session reads/tools use authenticated `userId` filters; agent is capped at five steps; tool code is sanitized before Docker execution | No application change required; deterministic ownership/agent tests remain passing | Live cross-user API testing still requires MongoDB, Redis, and the backend services |
| Secret exposure review | No confirmed exposure | NVIDIA key is not logged or returned; error logging contains messages only and request headers are not logged | No application change required | Keep real `.env` files untracked and do not print audit/environment secrets |

### Audit evidence

| Check | Result |
|---|---|
| Backend production `npm audit --omit=dev` | Passed: 0 vulnerabilities |
| Frontend production `npm audit --omit=dev` | Deferred: 4 advisories, 2 low and 2 moderate, in Monaco/DOMPurify and React Router |
| Backend all-dependency audit | Deferred: 3 high development-only `nodemon` chain advisories |
| Frontend all-dependency audit | Deferred: 13 advisories, including build-tool and router paths requiring breaking upgrades |
| Docker sandbox static review | Passed: network, memory, CPU, PID, timeout, non-root, dropped capabilities, read-only root, bounded output, validated paths, cleanup, and no host fallback are implemented |
| Real Docker isolation and cleanup | Blocked: Docker Desktop Linux daemon unavailable; no live pass claimed |
| Backend QA | Passed: 13/13 tests |
| Backend/frontend typechecks | Passed |
| Frontend production build | Passed |
| Backend syntax checks | Passed |
| `git diff --check` | Passed |

## Milestone #12 release candidate validation

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Worktree and diff review | Passed | Existing changes were preserved; no reset or destructive cleanup was performed; `git diff --check` passed |
| Docker CLI | Passed | Docker CLI `29.8.2` is installed and uses the `desktop-linux` context |
| Docker Linux daemon | Blocked | `docker version` and `docker info` cannot connect to `dockerDesktopLinuxEngine`; Docker Desktop must be started |
| Run On image tags | Blocked | Image enumeration cannot run while the daemon is unavailable |
| Real isolated language execution | Blocked | Python, Java, C++, and JavaScript real-executor checks require the unavailable Docker daemon |
| Real container cleanup | Blocked | Successful and timeout cleanup cannot be observed without the daemon |
| Host fallback protection | Passed by deterministic test | Docker-unavailable behavior raises structured infrastructure failure; no host execution fallback exists |
| MongoDB and Redis | Blocked | `127.0.0.1:27017`, `27018`, `6379`, and `6380` were unreachable; no local services were started |
| Backend/frontend availability | Blocked | Ports `5000` and `3000` were unreachable because persistence prerequisites were unavailable |
| NVIDIA effective configuration | Passed | Effective model is `deepseek-ai/deepseek-coder-6.7b-instruct`; credential presence was confirmed without exposing its value |
| NVIDIA inference | Blocked externally | One minimal request returned HTTP `403` categorized as authorization rejected; no repeated retries were made |
| Authenticated integration flows | Blocked | Backend and persistence services were unavailable; no fabricated live result is claimed |
| Browser Debug Session persistence | Blocked | Frontend and backend were unavailable; navigation/refresh persistence was not tested |
| Backend QA | Passed | 13/13 deterministic tests |
| Backend/frontend typechecks | Passed | Both typechecks completed successfully |
| Frontend production build | Passed | Vite production build completed successfully |
| Backend syntax checks | Passed | Server, worker, startup, AI, executor, tool, and agent modules parsed successfully |
| Dependency audits | Mixed | Backend production: 0 vulnerabilities; frontend production: 4 deferred Monaco/DOMPurify and React Router advisories |

The release candidate is not release-ready because Docker, MongoDB/Redis, authenticated application flows, browser persistence, and NVIDIA inference were not live-verified. Required next actions are to start Docker Desktop, provide reachable dedicated test MongoDB/Redis services, and use an NVIDIA credential authorized for the configured model. No Milestone #13 work was started.

## Milestone #12 continuation check

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Docker Linux daemon | Blocked | `docker version` and `docker info` still cannot connect to `dockerDesktopLinuxEngine` |
| Run On images and live executor | Blocked | Image listing/build, four-language execution, and cleanup checks require the unavailable daemon |
| MongoDB, Redis, backend, frontend | Blocked | Ports `27017`, `27018`, `6379`, `6380`, `5000`, and `3000` were all unreachable; no services were started |
| NVIDIA retry | Blocked externally | One bounded request using `deepseek-ai/deepseek-coder-6.7b-instruct` returned HTTP `403` with category `authorization_rejected`; credential/model access must be updated |
| Backend regression | Passed | 13/13 tests, typecheck, and syntax checks passed |
| Frontend regression | Passed | Typecheck and production build passed |
| Diff hygiene | Passed | `git diff --check` passed; existing worktree changes were preserved |

No live authentication, execution, patch verification, debug-session persistence, browser refresh, or dashboard integration result is claimed because the required services remain unavailable.

## Milestone #12 live integration completion attempt

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Docker Desktop Linux engine | Passed | Docker Desktop started with `docker desktop start`; Docker server `29.8.2`, Linux `x86_64`, context `desktop-linux` |
| Execution images | Passed | `runforge-python:latest`, `runforge-java:latest`, `runforge-cpp:latest`, and `runforge-javascript:latest` already existed; no rebuild was needed |
| Isolated MongoDB | Passed | Existing `runforge-milestone10-mongo` container restarted with loopback binding `127.0.0.1:27018`; Mongo ping returned `1` |
| Isolated Redis | Passed | Existing `runforge-milestone10-redis` container restarted with loopback binding `127.0.0.1:6380`; Redis returned `PONG` |
| Backend and worker | Passed | API health returned HTTP `200`; MongoDB connected; Redis ready; BullMQ worker listening |
| Frontend | Passed | Vite served the real browser flow on `http://127.0.0.1:3000` |
| Browser signup/authentication | Passed | Dedicated account created through the UI and redirected to Dashboard |
| Four-language queued execution | Passed | Authenticated API returned `202`; Python stdin, JavaScript, Java, and C++ completed with exit code `0` and expected output |
| Runtime failure | Passed | Browser Python `NameError` execution returned isolated stderr and displayed `AI Analysis Unavailable` |
| Timeout cleanup | Passed | Real JavaScript infinite loop returned `timedOut: true`, exit code `-1`; no execution container remained afterward |
| Debug-session persistence | Passed | Failed original plus fixed attempt persisted as one verified session with source, attempt, runtime, exit code, and verification data |
| Browser History and refresh | Passed | History displayed the verified session; full Debug Session route retained the same data after reload |
| Non-AI debug tools | Passed | `inspect_source`, `inspect_logs`, and `run_tests` returned HTTP `200`; two manual tests passed |
| Cross-user session access | Passed | Second authenticated user received HTTP `404` for the first user's session |
| Agent and generated tests | Blocked by NVIDIA | Agent recorded a failed AI decision; generated-tests endpoint returned HTTP `502` with upstream NVIDIA HTTP `403` |
| NVIDIA inference | Blocked externally | One bounded request with the configured model returned HTTP `403 authorization_rejected`; credential/model entitlement must be updated |
| Frontend API URL | Fixed | Normalized `VITE_API_URL` to prevent duplicate `/api` prefixes discovered during browser signup |
| Local CORS allowlist | Fixed | Added `http://127.0.0.1:3000`, the actual loopback Vite origin used by the browser |
| Redis URL handling | Fixed | Plain `redis://` URLs now use the configured endpoint instead of falling through to port `6379` |
| Manual test count display | Fixed | Debug Session UI now displays `2 passed` when manual tests exist without generated tests, instead of `2/0` |

This live run verifies the core authenticated execution and persistence workflow. AI diagnosis, generated tests, and AI-agent self-correction remain blocked solely by NVIDIA authorization. No Milestone #13 work was started.

## Milestone #12 new NVIDIA key validation

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Updated `.env` inspection | Passed | `NVIDIA_API_KEY` is present and non-whitespace-padded; `AI_MODEL` is `deepseek-ai/deepseek-coder-6.7b-instruct`; the key was never printed |
| API/worker configuration reload | Passed | Backend restarted; API returned HTTP `200`; MongoDB connected; Redis ready; in-process BullMQ worker listening |
| Direct NVIDIA inference | Blocked | One bounded request to the configured NIM chat-completions endpoint returned HTTP `404`; no raw response or authorization header was recorded |
| NVIDIA interpretation | Unresolved external configuration | Confirm that the new account/key is entitled to the selected model and supports `/v1/chat/completions`; do not repeatedly retry the rejected request |
| AI debugging workflow | Not run | Completion requires successful direct inference; no diagnosis, patch, generated tests, or agent result was fabricated |
| Final backend QA/typecheck/syntax | Passed | 13/13 tests, typecheck, and relevant syntax checks passed |
| Final frontend typecheck/build | Passed | Typecheck and production build passed |
| Final diff hygiene | Passed | `git diff --check` passed; `.env` was not modified or committed |

## Run On branding and visual validation

Date: 2026-10-15

| Area | Result | Evidence |
|---|---|---|
| Product identity | Passed | User-facing shell, auth, dashboard, editor demos, metadata, README, demo guide, resume, screenshot captions, and QA headings use `Run On` |
| Design tokens | Passed | `frontend/src/index.css` defines the required warm-neutral, deep-teal, semantic success/warning/error, border, and focus tokens |
| Purple visual identity | Passed | No purple-family utility or gradient references remain in `frontend/src`; Monaco now uses the neutral `vs` theme |
| Browser visual check | Passed | Fresh Vite render showed the light Run On dashboard with teal actions, neutral surfaces, and preserved red/green activity states |
| Shared navigation | Passed | Run On wordmark, terminal icon, Dashboard, Editor, History, and Debug Sessions entries render without React key warnings |
| Compatibility identifiers | Intentional | `runforge-*` Docker/image/temp/test slugs and `codeai` local database/temp paths remain for runtime/deployment compatibility |

## NVIDIA model switch validation

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Local model configuration | Passed | Only `AI_MODEL` in `backend/.env` was changed to the exact ID `deepseek-ai/deepseek-v4.1-flash`; the key and other settings were preserved |
| Backend and worker reload | Passed | Backend restarted; health returned HTTP `200`; MongoDB connected; Redis ready; in-process BullMQ worker listening |
| Bounded NVIDIA inference | Blocked by connectivity | One request using the application endpoint and request format ended without an HTTP response and was categorized as `network_error` |
| AI workflow | Not run | Direct inference did not return HTTP `200`; no diagnosis, patch, agent, or verification result was fabricated |
| Required regression checks | Passed | Backend tests/typecheck/syntax, frontend typecheck/build, and `git diff --check` passed after the model-only configuration change |

## NVIDIA HTTP 404 diagnosis

Date: 2026-10-15

| Check | Result | Evidence |
|---|---|---|
| Authenticated `GET /v1/models` | Passed | NVIDIA returned HTTP `200`; the configured key was present but never printed |
| Exact model in catalog | Listed | `deepseek-ai/deepseek-coder-6.7b-instruct` appeared in the returned model IDs; the catalog contained 80 IDs |
| Other current DeepSeek catalog model | Listed | `deepseek-ai/deepseek-v4.1-flash` also appeared in the returned model IDs |
| Previous inference detail | Sanitized | The prior bounded inference result was HTTP `404` with no raw provider body retained in local logs; no credentials, account identifiers, or headers were exposed |
| Official catalog page | Inconsistent | The exact Coder model page returned HTTP `404`; the current DeepSeek-V4.1-Flash page documents the same `https://integrate.api.nvidia.com/v1/chat/completions` endpoint and model/message request shape |
| Diagnosis | Provider-side availability/routing issue | The model is listed by `/v1/models`, but its official catalog page and inference route do not resolve successfully; this is not evidence of a local `/api` prefix or request-format defect |
| Required next action | User/provider action | Ask NVIDIA support to confirm endpoint entitlement/routing for the account and exact model, or use a model whose catalog page and inference endpoint are active; do not change `.env` automatically |
