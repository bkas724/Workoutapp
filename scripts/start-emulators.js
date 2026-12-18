const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

function findJava21Home() {
    const candidates = [];

    if (process.env.JAVA_HOME) {
        candidates.push(process.env.JAVA_HOME);
    }

    const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local');
    const adoptiumDir = path.join(localAppData, 'Programs', 'Eclipse Adoptium');
    if (fs.existsSync(adoptiumDir)) {
        const entries = fs.readdirSync(adoptiumDir)
            .filter(name => /^jdk-2[1-9]/i.test(name))
            .sort()
            .reverse();
        for (const entry of entries) {
            candidates.push(path.join(adoptiumDir, entry));
        }
    }

    const programFilesAdoptium = path.join('C:\\Program Files', 'Eclipse Adoptium');
    if (fs.existsSync(programFilesAdoptium)) {
        const entries = fs.readdirSync(programFilesAdoptium)
            .filter(name => /^jdk-2[1-9]/i.test(name))
            .sort()
            .reverse();
        for (const entry of entries) {
            candidates.push(path.join(programFilesAdoptium, entry));
        }
    }

    for (const dir of candidates) {
        const javaExe = path.join(dir, 'bin', process.platform === 'win32' ? 'java.exe' : 'java');
        if (fs.existsSync(javaExe) && /jdk-2[1-9]|java-2[1-9]|21\./i.test(dir)) {
            return dir;
        }
    }
    return null;
}

function resolveFirebaseCmd() {
    if (process.platform === 'win32') {
        const appData = process.env.APPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Roaming');
        const globalCmd = path.join(appData, 'npm', 'firebase.cmd');
        if (fs.existsSync(globalCmd)) {
            return globalCmd;
        }
    }
    return 'firebase';
}

const env = { ...process.env };
// Preserve Windows' exact PATH key casing (often "Path") so we never shadow/wipe it
const pathKey = Object.keys(env).find(k => k.toLowerCase() === 'path') || 'PATH';
const java21Home = findJava21Home();

if (java21Home) {
    env.JAVA_HOME = java21Home;
    env[pathKey] = `${path.join(java21Home, 'bin')}${path.delimiter}${env[pathKey] || ''}`;
    console.log(`☕ Using Java 21 from: ${java21Home}`);
} else {
    console.log('⚠️  Could not auto-detect a JDK 21 folder; using system default Java.');
}

const extraArgs = process.argv.slice(2);
const args = ['emulators:start', ...extraArgs];
const firebaseBin = resolveFirebaseCmd();

console.log(`🚀 Starting Firebase Emulators: firebase ${args.join(' ')}`);
console.log('🌐 Open app in emulator mode at: http://localhost:5000/?emulator=true\n');

const child = process.platform === 'win32'
    ? spawn('cmd.exe', ['/c', firebaseBin, ...args], { stdio: 'inherit', env })
    : spawn(firebaseBin, args, { stdio: 'inherit', env });

child.on('exit', (code) => {
    process.exit(code ?? 0);
});
