const { runTests } = require("@vscode/test-electron");
runTests({
  extensionDevelopmentPath: process.cwd(),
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
