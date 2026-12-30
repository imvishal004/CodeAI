const baseUrl = process.env.API_URL || "http://127.0.0.1:5000";

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const body = await response.json();
  return { status: response.status, body };
}

async function main() {
  const email = `milestone10-${Date.now()}@example.test`;
  const registration = await request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name: "Milestone Ten", email, password: "Milestone10-Test!" }),
  });
  const token = registration.body.data.token;
  const auth = { Authorization: `Bearer ${token}` };

  const queued = await request("/api/executions", {
    method: "POST",
    headers: auth,
    body: JSON.stringify({
      language: "python",
      code: "print(1 / 0)",
      input: "",
    }),
  });
  const executionId = queued.body.data.executionId;
  let execution;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const response = await request(`/api/executions/${executionId}`, { headers: auth });
    execution = response.body.data;
    if (["completed", "failed", "timeout"].includes(execution.status)) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  const stats = await request("/api/executions/stats", { headers: auth });
  const unauthenticated = await request(`/api/executions/${executionId}`);
  console.log(JSON.stringify({
    registrationStatus: registration.status,
    queuedStatus: queued.status,
    executionStatus: execution?.status,
    exitCode: execution?.exitCode,
    hasError: Boolean(execution?.error),
    statsStatus: stats.status,
    unauthenticatedStatus: unauthenticated.status,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
