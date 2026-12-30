# Run On demo guide

This guide explains how to run the repository and walk through the intended demo flow using the real implementation in this codebase.

## Current environment status

The current machine cannot complete the live stack verification because:

- the configured MongoDB Atlas cluster is unreachable due to IP allowlisting and the backend logs an Atlas connection error
- Docker is not installed in this environment, so the local MongoDB and Redis containers cannot be started here
- the Docker execution images cannot be built or run without a Docker daemon

This means the demo steps below are the reproducible setup path for a working local environment, not a claim that the live app was successfully started in this session.

## Prerequisites

- Node.js 20+
- npm
- Docker Desktop or equivalent local container runtime
- MongoDB 7.x and Redis 7.x
- A valid `NVIDIA_API_KEY` for the AI diagnosis path

## Local startup

### 1. Install dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 2. Start MongoDB and Redis

```bash
docker run -d --name runforge-mongo -p 27017:27017 mongo:7

docker run -d --name runforge-redis -p 6379:6379 redis:7
```

If you are using a managed database instead of local containers, update the relevant `MONGODB_URI` and `REDIS_URL` values in `backend/.env` before starting the app.

### 2a. Build execution images

From the repository root, build the images used by the executor:

```bash
docker build -t runforge-python:latest -f docker/python/Dockerfile .
docker build -t runforge-java:latest -f docker/java/Dockerfile .
docker build -t runforge-cpp:latest -f docker/cpp/Dockerfile .
docker build -t runforge-javascript:latest -f docker/javascript/Dockerfile .
```

The executor uses `docker run --rm` with no network, non-root UID `1000:1000`, dropped capabilities, `no-new-privileges`, a read-only root filesystem, a writable temporary tmpfs, memory/CPU/PID limits, and a per-execution bind mount. Docker failures return a structured `503` infrastructure error; submitted code is never run directly on the backend host.

### 3. Configure environment variables

Use the repo configuration from `backend/.env.example` and add the required values in `backend/.env`:

```bash
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
MONGODB_URI=mongodb://localhost:27017/codeai
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
EXECUTION_TIMEOUT=10000
HOST_TEMP_DIR=/tmp/codeai
DOCKER_IMAGE_PREFIX=runforge
DOCKER_MEMORY_LIMIT=256m
DOCKER_CPU_LIMIT=1.0
DOCKER_PIDS_LIMIT=64
NVIDIA_API_KEY=nvapi-...
AI_MODEL=deepseek-ai/deepseek-v4.1-flash
AI_TEMPERATURE=1
AI_TOP_P=1
AI_MAX_TOKENS=4096
AI_FIRST_CHUNK_TIMEOUT=60000
AI_IDLE_TIMEOUT=30000
AI_ENABLED=true
```

### 4. Start the backend

```bash
cd backend
npm run dev
```

The API should respond on `http://localhost:5000/api/health` once MongoDB and Redis are reachable.

### 5. Start the frontend

```bash
cd frontend
npm run dev -- --host 0.0.0.0
```

Open the app at:

- http://localhost:3000/

## Demo user

Create a test account in the app using any non-sensitive example values. For example:

- name: `Demo User`
- email: `demo@runon.local`
- password: `Demo123!`

Do not use personal data or real credentials.

## Demo flow

### Python demo: name error

On the dashboard, open a guided demo or navigate to the editor with a demo preset. The default demo examples are defined in [frontend/src/data/demoExamples.js](../frontend/src/data/demoExamples.js).

Trigger a runtime failure with a demo such as:

```python
name = "Run On"
print(f"Hello, {missing_name}!")
```

Expected results:

1. The execution fails with a Python error and captured stderr.
2. The worker marks the execution as failed and calls the NVIDIA AI diagnosis path.
3. The AI panel surfaces diagnosis, root cause, affected line, and suggested patch.
4. The patch diff is shown and the user can choose the Apply Fix action.
5. The system reruns the patched code and reports whether the fix is verified or failed.

### Java demo

Use a Java case that triggers a compile-time or runtime issue, then repeat the same flow:

1. run the code
2. inspect the diagnosis panel
3. review the diff
4. apply the fix
5. confirm verification output

### C++ demo

Use a `std::cout` or input issue that fails and inspect the same lifecycle.

### JavaScript demo

Use a simple reference error or syntax error and confirm that the output, error, and AI diagnosis appear in the same UI.

## Agent / debug-session workflow

The actual backend supports a bounded debugging agent with five steps maximum. The relevant implementation is in:

- [backend/src/services/debugAgentService.js](../backend/src/services/debugAgentService.js)
- [backend/src/services/debugToolService.js](../backend/src/services/debugToolService.js)

The intended UX is:

1. open a debug session after a failed run
2. inspect source and logs
3. execute or rerun code in isolation
4. generate tests
5. review tool activity and final status
6. confirm the session persists with verification state

## Expected outcomes

When the stack is healthy, the app should show:

- execution output and error text from the sandbox
- AI diagnosis after a failed run
- patch preview and diff
- Apply Fix action and verification status
- Debug Session page with attempt history and tool activity

## Troubleshooting

### Backend is not reachable on /api/health

Check the following:

- MongoDB is running and reachable
- Redis is running and reachable
- `backend/.env` contains valid values and no malformed connection strings
- the MongoDB IP is whitelisted if using Atlas

The observed failure in this session was:

```text
MongoDB connection error: Could not connect to any servers in your MongoDB Atlas cluster. One common reason is that you're trying to access the database from an IP that isn't whitelisted.
```

### Docker is missing

If `docker` is not installed, you cannot run the local MongoDB and Redis containers for this repo in that environment.

### NVIDIA AI is unavailable

If the AI diagnosis flow fails, verify:

- `NVIDIA_API_KEY` is set
- the environment can reach `integrate.api.nvidia.com`
- the AI model value matches the installed configuration

Never print or log API keys in terminal output, browser console output, or screenshots.

## Related files

- [README.md](../README.md)
- [docs/QA.md](./QA.md)
- [docs/screenshots/README.md](./screenshots/README.md)
- [backend/src/services/aiService.js](../backend/src/services/aiService.js)
- [backend/src/services/isolatedExecutor.js](../backend/src/services/isolatedExecutor.js)
