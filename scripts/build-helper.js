// Builds the native helper, native/ (Rust), into native/bin/HilalHelper.exe.
//
// Needs Rust (https://rustup.rs). It is built with Rust's GNU toolchain, which needs no Visual
// Studio and is downloaded the first time.
//
// Usage: node scripts/build-helper.js          (also runs when the source is newer than the helper)
//        node scripts/build-helper.js --test   (runs the helper's own tests)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const native = path.resolve(__dirname, '..', 'native');
const output = path.join(native, 'bin', 'HilalHelper.exe');
const TOOLCHAIN = 'stable-x86_64-pc-windows-gnu';

// Rust keeps hundreds of MB of build files. Not in the project, which may be in OneDrive.
const target = process.env.CARGO_TARGET_DIR || path.join(os.tmpdir(), 'hilal-helper-build');
const env = { ...process.env, CARGO_TARGET_DIR: target, RUSTUP_TOOLCHAIN: TOOLCHAIN };

const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');

/** Rust's tools: where its installer puts them, or anywhere on the PATH. */
function tool(name) {
  const file = path.join(cargoHome, 'bin', `${name}.exe`);
  return fs.existsSync(file) ? file : name;
}

/** LLVM's llvm-ar.exe in the GNU toolchain, or null if that (or its LLVM tools) isn't there. */
function findLlvmAr() {
  try {
    const root = execFileSync(tool('rustc'), ['--print', 'sysroot'], { env, encoding: 'utf8', windowsHide: true }).trim();
    const file = path.join(root, 'lib', 'rustlib', 'x86_64-pc-windows-gnu', 'bin', 'llvm-ar.exe');
    return fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
}

/**
 * The GNU toolchain has everything to build without Visual Studio, except a "dlltool" that works
 * on its own. LLVM's does, and it's the same program as its llvm-ar under another name.
 */
function flags() {
  let llvmAr = findLlvmAr();
  if (!llvmAr) {
    try {
      const args = ['toolchain', 'install', TOOLCHAIN, '--profile', 'minimal', '--component', 'llvm-tools', '--no-self-update'];
      execFileSync(tool('rustup'), args, { env, stdio: 'inherit', windowsHide: true });
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
    llvmAr = findLlvmAr();
  }
  if (!llvmAr) return []; // Rust without rustup: use it as it is, with its own linker
  const dlltool = path.join(target, 'llvm-dlltool.exe');
  fs.mkdirSync(target, { recursive: true });
  fs.copyFileSync(llvmAr, dlltool);
  // The last one keeps your Windows user name out of the helper: Rust puts the paths of its sources in it.
  return [`-Cdlltool=${dlltool}`, '-Clinker=rust-lld', '-Clinker-flavor=ld.lld', `--remap-path-prefix=${cargoHome}=cargo`];
}

function cargo(...args) {
  try {
    const extra = flags();
    const rustflags = extra.length ? { CARGO_ENCODED_RUSTFLAGS: extra.join('\x1f') } : {};
    execFileSync(tool('cargo'), [...args, '--locked'], { cwd: native, env: { ...env, ...rustflags }, stdio: 'inherit', windowsHide: true });
  } catch (err) {
    if (err.code === 'ENOENT') throw new Error('Rust was not found. Install it from https://rustup.rs and run "npm run setup" again.');
    throw new Error(`The native helper could not be built: ${err.message}`);
  }
}

/** Is the helper missing, or older than its source? */
function outdated() {
  if (!fs.existsSync(output)) return true;
  const src = path.join(native, 'src');
  const sources = [path.join(native, 'Cargo.toml'), path.join(native, 'Cargo.lock'), ...fs.readdirSync(src).map((f) => path.join(src, f))];
  const built = fs.statSync(output).mtimeMs;
  return sources.some((f) => fs.statSync(f).mtimeMs > built);
}

function build() {
  cargo('build', '--release');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  try {
    fs.copyFileSync(path.join(target, 'release', 'HilalHelper.exe'), output);
  } catch (err) {
    if (err.code === 'EBUSY' || err.code === 'EPERM') throw new Error('The native helper is in use. Quit Hilal and try again.');
    throw err;
  }
  const now = new Date();
  fs.utimesSync(output, now, now); // a copy keeps the old time
  return output;
}

module.exports = { build, outdated, output };

if (require.main === module) {
  try {
    if (process.argv.includes('--test')) cargo('test');
    else console.log(`Built ${path.relative(process.cwd(), build())}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
