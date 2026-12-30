const childProcess = require("child_process");
const fs = require("fs-extra");
const path = require("path");
const os = require("os");
const { v4: uuidv4 } = require("uuid");

const MAX_OUTPUT_BYTES = 1 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 10000;
const CONTAINER_WORKDIR = "/workspace";
const CONTAINER_USER = "1000:1000";

class DockerInfrastructureError extends Error {
  constructor(message, code = "DOCKER_UNAVAILABLE") {
    super(message);
    this.name = "DockerInfrastructureError";
    this.code = code;
    this.statusCode = 503;
    this.infrastructure = true;
  }
}

const LANG_CONFIG = {
  python: {
    fileName: "solution.py",
    imageName: "python",
    build: null,
    run: ["python3", `${CONTAINER_WORKDIR}/solution.py`],
  },
  javascript: {
    fileName: "solution.js",
    imageName: "javascript",
    build: null,
    run: ["node", `${CONTAINER_WORKDIR}/solution.js`],
  },
  java: {
    fileName: "Main.java",
    imageName: "java",
    build: ["javac", `${CONTAINER_WORKDIR}/Main.java`],
    run: ["java", "-cp", CONTAINER_WORKDIR, "Main"],
  },
  cpp: {
    fileName: "solution.cpp",
    imageName: "cpp",
    build: [
      "g++",
      "-O2",
      "-o",
      `${CONTAINER_WORKDIR}/solution`,
      `${CONTAINER_WORKDIR}/solution.cpp`,
    ],
    run: [`${CONTAINER_WORKDIR}/solution`],
  },
};

function getSetting(name, fallback) {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
}

function getImageName(language) {
  const prefix = getSetting("DOCKER_IMAGE_PREFIX", "runforge").replace(/[:/]+$/, "");
  return `${prefix}-${LANG_CONFIG[language].imageName}:latest`;
}

function getExecutionLimits() {
  return {
    memory: getSetting("DOCKER_MEMORY_LIMIT", "256m"),
    cpus: getSetting("DOCKER_CPU_LIMIT", "1.0"),
    pids: getSetting("DOCKER_PIDS_LIMIT", "64"),
  };
}

function buildDockerArgs(language, tempDir, command) {
  const limits = getExecutionLimits();
  const containerName = `runforge-${path.basename(tempDir)}-${language}`;
  return [
    "run",
    "--interactive",
    "--rm",
    "--name",
    containerName,
    "--network",
    "none",
    "--memory",
    limits.memory,
    "--cpus",
    limits.cpus,
    "--pids-limit",
    limits.pids,
    "--cap-drop",
    "ALL",
    "--security-opt",
    "no-new-privileges:true",
    "--read-only",
    "--tmpfs",
    "/tmp:rw,noexec,nosuid,size=64m",
    "--user",
    CONTAINER_USER,
    "--mount",
    `type=bind,src=${tempDir},dst=${CONTAINER_WORKDIR}`,
    "--workdir",
    CONTAINER_WORKDIR,
    getImageName(language),
    ...command,
  ];
}

function buildDockerEnvironment() {
  const names = [
    "PATH",
    "DOCKER_CONFIG",
    "DOCKER_HOST",
    "HOME",
    "USERPROFILE",
    "TEMP",
    "TMP",
    "SystemRoot",
    "LANG",
  ];
  return Object.fromEntries(
    names
      .filter((name) => process.env[name] !== undefined)
      .map((name) => [name, process.env[name]])
  );
}

function appendOutput(current, chunk) {
  const currentBytes = Buffer.byteLength(current, "utf8");
  if (currentBytes >= MAX_OUTPUT_BYTES) return current;

  const text = chunk.toString("utf8");
  const availableBytes = MAX_OUTPUT_BYTES - currentBytes;
  if (Buffer.byteLength(text, "utf8") <= availableBytes) {
    return current + text;
  }

  return current + Buffer.from(text, "utf8")
    .subarray(0, availableBytes)
    .toString("utf8");
}

function runDocker(language, tempDir, command, stdinData, timeoutMs) {
  return new Promise((resolve, reject) => {
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;
    let timer;
    const containerName = `runforge-${path.basename(tempDir)}-${language}`;

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };

    let proc;
    try {
      proc = childProcess.spawn("docker", buildDockerArgs(language, tempDir, command), {
        cwd: os.tmpdir(),
        env: buildDockerEnvironment(),
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (error) {
      finish(reject, new DockerInfrastructureError(
        `Docker execution unavailable: ${error.message}`
      ));
      return;
    }

    timer = setTimeout(() => {
      timedOut = true;
      try { proc.kill("SIGKILL"); } catch { /* process may already be closed */ }
      childProcess.spawn("docker", ["rm", "-f", containerName], {
        cwd: os.tmpdir(),
        env: buildDockerEnvironment(),
        stdio: "ignore",
      });
    }, timeoutMs);

    proc.stdout.on("data", (chunk) => {
      stdout = appendOutput(stdout, chunk);
    });
    proc.stderr.on("data", (chunk) => {
      stderr = appendOutput(stderr, chunk);
    });
    proc.on("error", (error) => {
      const message = error.code === "ENOENT"
        ? "Docker execution unavailable: Docker CLI was not found"
        : `Docker execution unavailable: ${error.message}`;
      finish(reject, new DockerInfrastructureError(message));
    });
    proc.on("close", (exitCode) => {
      if (timedOut) {
        finish(resolve, { stdout, stderr, exitCode: -1, timedOut: true });
        return;
      }
      if (exitCode === 125) {
        finish(reject, new DockerInfrastructureError(
          `Docker execution unavailable: ${stderr.trim() || "container could not start"}`,
          "DOCKER_RUNTIME_ERROR"
        ));
        return;
      }
      finish(resolve, {
        stdout,
        stderr,
        exitCode: exitCode ?? -1,
        timedOut: false,
      });
    });

    try {
      if (stdinData && stdinData.trim()) proc.stdin.write(stdinData);
      proc.stdin.end();
    } catch {
      // The container may exit before stdin is written.
    }
  });
}

function getExecutionBaseDir() {
  const configured = process.env.HOST_TEMP_DIR;
  if (configured && !path.isAbsolute(configured)) {
    throw new DockerInfrastructureError(
      "HOST_TEMP_DIR must be an absolute path",
      "INVALID_EXECUTION_PATH"
    );
  }

  const baseDir = path.resolve(
    configured || path.join(os.tmpdir(), "runforge-executions")
  );
  const root = path.parse(baseDir).root;
  if (baseDir === root) {
    throw new DockerInfrastructureError(
      "HOST_TEMP_DIR cannot be a filesystem root",
      "INVALID_EXECUTION_PATH"
    );
  }
  return baseDir;
}

function assertChildPath(parent, child) {
  const relative = path.relative(parent, child);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new DockerInfrastructureError(
      "Execution directory escaped the configured temporary directory",
      "INVALID_EXECUTION_PATH"
    );
  }
}

async function executeInDocker(language, code, input) {
  const config = LANG_CONFIG[language];
  if (!config) {
    throw new Error(
      `Unsupported language: ${language}. Supported: ${Object.keys(LANG_CONFIG).join(", ")}`
    );
  }

  const timeoutMs = Math.max(
    parseInt(process.env.EXECUTION_TIMEOUT, 10) || DEFAULT_TIMEOUT_MS,
    1
  );
  const executionId = uuidv4();
  const baseDir = getExecutionBaseDir();
  const tempDir = path.join(baseDir, executionId);
  assertChildPath(baseDir, tempDir);
  await fs.ensureDir(tempDir, { mode: 0o700 });

  const startedAt = Date.now();
  try {
    await fs.writeFile(path.join(tempDir, config.fileName), code, {
      encoding: "utf8",
      mode: 0o600,
    });

    if (config.build) {
      const buildResult = await runDocker(
        language,
        tempDir,
        config.build,
        "",
        Math.max(timeoutMs - (Date.now() - startedAt), 1)
      );
      if (buildResult.timedOut) {
        return {
          stdout: "",
          stderr: `Execution timed out after ${timeoutMs / 1000}s`,
          executionTime: timeoutMs,
          exitCode: -1,
          timedOut: true,
        };
      }
      if (buildResult.exitCode !== 0) {
        return {
          stdout: "",
          stderr: buildResult.stderr || buildResult.stdout,
          executionTime: Date.now() - startedAt,
          exitCode: buildResult.exitCode,
          timedOut: false,
        };
      }
    }

    const runResult = await runDocker(
      language,
      tempDir,
      config.run,
      input || "",
      Math.max(timeoutMs - (Date.now() - startedAt), 1)
    );
    if (runResult.timedOut) {
      return {
        stdout: "",
        stderr: `Execution timed out after ${timeoutMs / 1000}s`,
        executionTime: timeoutMs,
        exitCode: -1,
        timedOut: true,
      };
    }

    return {
      stdout: runResult.stdout.trim(),
      stderr: runResult.stderr.trim(),
      executionTime: Date.now() - startedAt,
      exitCode: runResult.exitCode,
      timedOut: false,
    };
  } finally {
    await fs.remove(tempDir).catch(() => {});
  }
}

module.exports = {
  LANG_CONFIG,
  DockerInfrastructureError,
  buildDockerArgs,
  executeInDocker,
};
