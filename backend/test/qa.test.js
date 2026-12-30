const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { mock, test, afterEach } = require("node:test");
const childProcess = require("node:child_process");
const fs = require("fs-extra");
const os = require("node:os");
const path = require("node:path");
const {
  buildDockerArgs,
  DockerInfrastructureError,
  executeInDocker,
} = require("../src/services/isolatedExecutor");
const { sanitizeCode, sanitizeInput } = require("../src/utils/sanitizer");
const DebugSession = require("../src/models/DebugSession");
const { runDebugAgent } = require("../src/services/debugAgentService");

const originalFindOne = DebugSession.findOne;

afterEach(() => {
  DebugSession.findOne = originalFindOne;
  mock.restoreAll();
});

function mockDockerProcess({ stdout = "ok", stderr = "", exitCode = 0, close = true, error } = {}) {
  const process = new EventEmitter();
  process.stdout = new EventEmitter();
  process.stderr = new EventEmitter();
  process.stdin = { write() {}, end() {} };
  process.kill = () => setImmediate(() => process.emit("close", null));

  setImmediate(() => {
    if (error) {
      process.emit("error", error);
      return;
    }
    if (!close) return;
    if (stdout) process.stdout.emit("data", Buffer.from(stdout));
    if (stderr) process.stderr.emit("data", Buffer.from(stderr));
    process.emit("close", exitCode);
  });
  return process;
}

function mockDockerSequence(sequence) {
  const calls = [];
  let index = 0;
  mock.method(childProcess, "spawn", (command, args) => {
    calls.push({ command, args });
    return mockDockerProcess(sequence[Math.min(index++, sequence.length - 1)]);
  });
  return calls;
}

test("Docker command construction enforces isolation controls for every language", () => {
  for (const language of ["python", "java", "cpp", "javascript"]) {
    const args = buildDockerArgs(language, path.join(os.tmpdir(), "runforge-exec"), ["echo", "ok"]);
    assert.equal(args[0], "run");
    assert.ok(args.includes("--rm"));
    assert.deepEqual(args.slice(args.indexOf("--network"), args.indexOf("--network") + 2), ["--network", "none"]);
    assert.ok(args.includes("--memory"));
    assert.ok(args.includes("--cpus"));
    assert.ok(args.includes("--pids-limit"));
    assert.deepEqual(args.slice(args.indexOf("--cap-drop"), args.indexOf("--cap-drop") + 2), ["--cap-drop", "ALL"]);
    assert.ok(args.includes("no-new-privileges:true"));
    assert.ok(args.includes("--read-only"));
    assert.ok(args.includes("--user"));
    assert.ok(args.includes("1000:1000"));
    assert.ok(args.some((arg) => arg.includes("dst=/workspace")));
  }
});

test("supported languages use Docker and return successful output", async () => {
  for (const language of ["python", "java", "cpp", "javascript"]) {
    const calls = mockDockerSequence([{ stdout: "ok" }, { stdout: "ok" }]);
    const result = await executeInDocker(language, "print('ok')", "");
    assert.equal(result.exitCode, 0);
    assert.equal(result.timedOut, false);
    assert.equal(result.stdout, "ok");
    assert.equal(calls[0].command, "docker");
    assert.ok(calls[0].args.includes("--network"));
    mock.restoreAll();
  }
});

test("runtime error returns failed stderr", async () => {
  mockDockerSequence([{ stderr: "boom", exitCode: 1 }]);
  const result = await executeInDocker("javascript", "throw new Error('boom')", "");
  assert.notEqual(result.exitCode, 0);
  assert.match(result.stderr, /boom/);
});

test("compilation failure returns compiler stderr", async () => {
  mockDockerSequence([{ stderr: "compile failed", exitCode: 1 }]);
  const result = await executeInDocker("java", "class Main {}", "");
  assert.equal(result.exitCode, 1);
  assert.match(result.stderr, /compile failed/);
});

test("execution timeout kills the Docker process", async () => {
  const previousTimeout = process.env.EXECUTION_TIMEOUT;
  process.env.EXECUTION_TIMEOUT = "20";
  mockDockerSequence([{ close: false }]);
  try {
    const result = await executeInDocker("javascript", "while (true) {}", "");
    assert.equal(result.timedOut, true);
    assert.equal(result.exitCode, -1);
  } finally {
    if (previousTimeout === undefined) delete process.env.EXECUTION_TIMEOUT;
    else process.env.EXECUTION_TIMEOUT = previousTimeout;
  }
});

test("stdout is truncated at one megabyte", async () => {
  mockDockerSequence([{ stdout: "x".repeat(1024 * 1024 + 100) }]);
  const result = await executeInDocker("javascript", "console.log('x')", "");
  assert.equal(result.stdout.length, 1024 * 1024);
});

test("multibyte stdout is truncated at one megabyte by bytes", async () => {
  mockDockerSequence([{ stdout: "😀".repeat(1024 * 1024) }]);
  const result = await executeInDocker("javascript", "console.log('😀')", "");
  assert.ok(Buffer.byteLength(result.stdout, "utf8") <= 1024 * 1024);
});

test("execution directory is removed after Docker completes", async () => {
  const previousTempDir = process.env.HOST_TEMP_DIR;
  const baseDir = await fs.mkdtemp(path.join(os.tmpdir(), "runforge-test-"));
  process.env.HOST_TEMP_DIR = baseDir;
  const calls = mockDockerSequence([{ stdout: "ok" }]);
  try {
    await executeInDocker("javascript", "console.log('ok')", "");
    const mount = calls[0].args.find((arg) => arg.includes("dst=/workspace"));
    const executionDir = mount.split(",")[1].slice(4);
    assert.equal(await fs.pathExists(executionDir), false);
  } finally {
    if (previousTempDir === undefined) delete process.env.HOST_TEMP_DIR;
    else process.env.HOST_TEMP_DIR = previousTempDir;
    await fs.remove(baseDir);
  }
});

test("Docker unavailability is returned as a structured infrastructure error", async () => {
  mockDockerSequence([{ error: Object.assign(new Error("spawn docker ENOENT"), { code: "ENOENT" }) }]);
  await assert.rejects(
    executeInDocker("javascript", "console.log('ok')", ""),
    (error) => {
      assert.ok(error instanceof DockerInfrastructureError);
      assert.equal(error.code, "DOCKER_UNAVAILABLE");
      assert.equal(error.statusCode, 503);
      return true;
    }
  );
});

test("relative execution paths are rejected", async () => {
  const previousTempDir = process.env.HOST_TEMP_DIR;
  process.env.HOST_TEMP_DIR = "relative/path";
  try {
    await assert.rejects(
      executeInDocker("javascript", "console.log('ok')", ""),
      (error) => error.code === "INVALID_EXECUTION_PATH"
    );
  } finally {
    if (previousTempDir === undefined) delete process.env.HOST_TEMP_DIR;
    else process.env.HOST_TEMP_DIR = previousTempDir;
  }
});

test("invalid input and unsafe code are rejected", () => {
  assert.throws(() => sanitizeCode("x".repeat(50001)), /50 000/);
  assert.throws(() => sanitizeInput("x".repeat(10001)), /10 000/);
  assert.ok(sanitizeCode("require('child_process')").unsafePatterns.length > 0);
});

test("agent stops exactly at five steps", async () => {
  DebugSession.findOne = () => ({ lean: async () => ({
    language: "javascript",
    originalCode: "console.log('original')",
    currentCode: "console.log('current')",
    diagnosis: null,
    verification: {},
  }) });

  const result = await runDebugAgent({
    sessionId: "session",
    userId: "user",
    requestDecision: async () => ({
      success: true,
      decision: { action: "tool", tool: "inspect_source", arguments: {} },
    }),
    toolRunner: async () => ({ code: "console.log('current')" }),
  });

  assert.equal(result.status, "max_steps");
  assert.equal(result.trace.length, 5);
});

test("agent records tool failures without crashing", async () => {
  DebugSession.findOne = () => ({ lean: async () => ({
    language: "javascript",
    originalCode: "",
    currentCode: "",
    diagnosis: null,
    verification: {},
  }) });

  const result = await runDebugAgent({
    sessionId: "session",
    userId: "user",
    maxSteps: 1,
    requestDecision: async () => ({
      success: true,
      decision: { action: "tool", tool: "inspect_logs", arguments: {} },
    }),
    toolRunner: async () => {
      throw new Error("logs unavailable");
    },
  });

  assert.equal(result.status, "max_steps");
  assert.equal(result.trace[0].error, "logs unavailable");
});
