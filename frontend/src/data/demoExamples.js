export const DEMO_EXAMPLES = {
  "python-name-error": {
    title: "Python NameError",
    language: "python",
    code: "value = 42\nprint(result)\n",
    input: "",
    description: "Undefined variable with an AI-generated fix path.",
  },
  "java-null-pointer": {
    title: "Java NullPointerException",
    language: "java",
    code: "public class Main {\n    public static void main(String[] args) {\n        String name = null;\n        System.out.println(name.toUpperCase());\n    }\n}\n",
    input: "",
    description: "Null dereference for diagnosis and verification.",
  },
  "cpp-runtime-error": {
    title: "C++ Runtime Error",
    language: "cpp",
    code: "#include <iostream>\nusing namespace std;\n\nint main() {\n    int divisor = 0;\n    cout << 10 / divisor << endl;\n    return 0;\n}\n",
    input: "",
    description: "Runtime failure that exercises patch and re-run behavior.",
  },
  "javascript-type-error": {
    title: "JavaScript TypeError",
    language: "javascript",
    code: "const user = { name: 'Run On' };\nconsole.log(user.profile.name);\n",
    input: "",
    description: "Nested property access with a recoverable type error.",
  },
};
