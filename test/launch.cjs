const { runTests } = require("@vscode/test-electron");
runTests({
  extensionDevelopmentPath: require("node:path").resolve(
    ".vscode-test/extension",
  ),
  extensionTestsPath: require.resolve("./host.cjs"),
  launchArgs: [
    "--disable-extensions",
    "--disable-gpu",
    "--no-sandbox",
    "--skip-welcome",
  ],
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
