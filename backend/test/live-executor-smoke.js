const fs = require("fs-extra");
const os = require("os");
const path = require("path");
const { executeInDocker } = require("../src/services/isolatedExecutor");

const programs = {
  python: {
    success: "print(1+1)",
    input: "print(input())",
    compile: "print(",
    runtime: "raise RuntimeError('boom')",
    timeout: "while True: pass",
    outputCap: "print('x' * 1100000)",
  },
  javascript: {
    success: "console.log(1+1)",
    input: "console.log(require('fs').readFileSync(0, 'utf8').trim())",
    compile: "console.log(",
    runtime: "throw new Error('boom')",
    timeout: "while (true) {}",
    outputCap: "console.log('x'.repeat(1100000))",
  },
  java: {
    success: "class Main { public static void main(String[] a) { System.out.println(1+1); } }",
    input: "import java.util.*; class Main { public static void main(String[] a) { Scanner s=new Scanner(System.in); System.out.println(s.nextLine()); } }",
    compile: "class Main {",
    runtime: "class Main { public static void main(String[] a) { throw new RuntimeException(\"boom\"); } }",
    timeout: "class Main { public static void main(String[] a) { while(true) {} } }",
    outputCap: "class Main { public static void main(String[] a) { System.out.println(\"x\".repeat(1100000)); } }",
  },
  cpp: {
    success: "#include <iostream>\nint main(){std::cout << 1+1;}",
    input: "#include <iostream>\nint main(){int x; std::cin >> x; std::cout << x;}",
    compile: "int main(){",
    runtime: "int main(){int* p=nullptr; return *p;}",
    timeout: "int main(){while(true){}}",
    outputCap: "#include <iostream>\n#include <string>\nint main(){std::cout << std::string(1100000, 'x');}",
  },
};

async function main() {
  const baseDir = await fs.mkdtemp(path.join(os.tmpdir(), "runforge-live-"));
  process.env.HOST_TEMP_DIR = baseDir;
  process.env.EXECUTION_TIMEOUT = "3000";
  const report = {};

  try {
    for (const [language, cases] of Object.entries(programs)) {
      report[language] = {};
      for (const [name, code] of Object.entries(cases)) {
        try {
          process.env.EXECUTION_TIMEOUT = name === "timeout" ? "1000" : "10000";
          const result = await executeInDocker(language, code, name === "input" ? "2\n" : "");
          report[language][name] = {
            exitCode: result.exitCode,
            timedOut: result.timedOut,
            stdoutBytes: Buffer.byteLength(result.stdout || ""),
            stderr: (result.stderr || "").slice(0, 100),
          };
        } catch (error) {
          report[language][name] = { error: error.code || error.message };
        }
      }
    }
    process.env.EXECUTION_TIMEOUT = "3000";
    const restrictions = {
      uid: "import os; print(os.getuid())",
      readOnlyRoot: "try:\n open('/etc/runforge-test', 'w').write('x')\n print('wrote')\nexcept Exception as error:\n print(type(error).__name__)",
      writableTmp: "open('/tmp/runforge-test', 'w').write('ok'); print('wrote')",
      network: "import socket\nsocket.setdefaulttimeout(1)\ntry:\n socket.create_connection(('1.1.1.1', 80))\n print('connected')\nexcept Exception as error:\n print(type(error).__name__)",
    };
    report.restrictions = {};
    for (const [name, code] of Object.entries(restrictions)) {
      const result = await executeInDocker("python", code, "");
      report.restrictions[name] = {
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        stdout: result.stdout,
        stderr: result.stderr,
      };
    }
    report.cleanup = (await fs.readdir(baseDir)).length === 0;
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await fs.remove(baseDir);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
