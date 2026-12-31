const { runTests } = require("@vscode/test-electron");
const fs = require("node:fs");
const path = require("node:path");
const profile = fs.mkdtempSync(path.resolve(".vscode-test/profile-"));
fs.mkdirSync(path.join(profile, "User"));
fs.writeFileSync(
  path.join(profile, "User", "settings.json"),
  JSON.stringify({
    "mdhtmleditor.allowScripts": true,
    "editor.formatOnSave": true,
  }),
);
runTests({
  vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH || undefined,
  extensionDevelopmentPath: require("node:path").resolve(
    ".vscode-test/extension",
  ),
  extensionTestsPath: require.resolve("./host.cjs"),
  launchArgs: [
    "--user-data-dir=" + profile,
    "--disable-extensions",
    "--disable-gpu",
    "--no-sandbox",
    "--skip-welcome",
  ],
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
