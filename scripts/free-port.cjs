const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

function readPortFromEnvFile() {
  const envPath = path.join(process.cwd(), ".env");

  if (!fs.existsSync(envPath)) {
    return null;
  }

  const envContent = fs.readFileSync(envPath, "utf8");
  const match = envContent.match(/^PORT\s*=\s*"?(\d+)"?\s*$/m);
  return match ? Number(match[1]) : null;
}

function resolvePort() {
  const fromArg = Number(process.argv[2]);
  const fromEnv = Number(process.env.PORT);
  const fromFile = readPortFromEnvFile();

  if (Number.isInteger(fromArg) && fromArg > 0) return fromArg;
  if (Number.isInteger(fromEnv) && fromEnv > 0) return fromEnv;
  if (Number.isInteger(fromFile) && fromFile > 0) return fromFile;

  return 3001;
}

function findListeningPids(port) {
  if (process.platform === "win32") {
    const output = execSync(`netstat -ano -p tcp | findstr :${port}`, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });

    return Array.from(
      new Set(
        output
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .filter((line) => /\sLISTENING\s/i.test(line))
          .map((line) => {
            const parts = line.split(/\s+/);
            return Number(parts[parts.length - 1]);
          })
          .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid),
      ),
    );
  }

  const output = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });

  return Array.from(
    new Set(
      output
        .split(/\r?\n/)
        .map((value) => Number(value.trim()))
        .filter((pid) => Number.isInteger(pid) && pid > 0 && pid !== process.pid),
    ),
  );
}

function killPid(pid) {
  if (process.platform === "win32") {
    execSync(`taskkill /PID ${pid} /F`, {
      stdio: ["ignore", "ignore", "ignore"],
    });
    return;
  }

  process.kill(pid, "SIGKILL");
}

function main() {
  const port = resolvePort();

  try {
    const pids = findListeningPids(port);

    if (!pids.length) {
      console.log(`[free-port] puerto ${port} ya estaba libre.`);
      return;
    }

    for (const pid of pids) {
      killPid(pid);
      console.log(`[free-port] proceso ${pid} liberado del puerto ${port}.`);
    }
  } catch {
    console.log(`[free-port] no se encontraron procesos escuchando en ${port}.`);
  }
}

main();
