/**
 * Process Manager — Singleton Pattern
 *
 * IT Term: Singleton Pattern
 * Purpose: Ensure only ONE instance of the bot runs at a time
 *
 * How it works:
 * 1. Creates a PID lock file when bot starts
 * 2. Checks if PID is still alive before starting
 * 3. Kills old process if zombie found
 * 4. Prevents race conditions
 */

import fs from "fs";
import path from "path";
import { exec } from "child_process";
import os from "os";

const homeDir = process.env.HOME || process.env.USERPROFILE;
const LOCK_DIR = path.join(homeDir, "Desktop", "Aaron-System", "03-ENGINE", "01-engine", ".locks");
const BOT_LOCK_FILE = path.join(LOCK_DIR, "telegram-bot.pid");
const SERVER_LOCK_FILE = path.join(LOCK_DIR, "dashboard-server.pid");

// Ensure lock directory exists
if (!fs.existsSync(LOCK_DIR)) {
  fs.mkdirSync(LOCK_DIR, { recursive: true });
}

/**
 * Check if a process is alive
 */
function isProcessAlive(pid) {
  try {
    // Sending signal 0 tests if process exists without killing it
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Kill a process by PID
 */
function killProcess(pid) {
  return new Promise((resolve) => {
    exec(`kill -9 ${pid}`, (error) => {
      if (error) {
        console.warn(`⚠️  Could not kill PID ${pid}: ${error.message}`);
      } else {
        console.log(`🔪 Killed zombie process: PID ${pid}`);
      }
      resolve();
    });
  });
}

/**
 * Acquire lock (for Telegram bot)
 * Returns: {success, message, pid}
 */
export async function acquireBotLock() {
  // Check if lock file exists
  if (fs.existsSync(BOT_LOCK_FILE)) {
    try {
      const oldPid = parseInt(fs.readFileSync(BOT_LOCK_FILE, "utf-8").trim());

      if (isProcessAlive(oldPid)) {
        return {
          success: false,
          message: `❌ Bot already running (PID: ${oldPid}). Kill it first: pkill -9 -f telegram-bot-v2`,
          pid: oldPid,
        };
      } else {
        // Zombie process found - clean it up
        console.log(`🧟 Found zombie bot process (PID: ${oldPid}). Cleaning up...`);
        await killProcess(oldPid);
        fs.unlinkSync(BOT_LOCK_FILE);
      }
    } catch (e) {
      console.warn(`⚠️  Error reading lock file: ${e.message}`);
      fs.unlinkSync(BOT_LOCK_FILE);
    }
  }

  // Write our PID
  const currentPid = process.pid;
  fs.writeFileSync(BOT_LOCK_FILE, String(currentPid));

  console.log(`✅ Bot lock acquired (PID: ${currentPid})`);

  return {
    success: true,
    message: `Bot lock acquired (PID: ${currentPid})`,
    pid: currentPid,
  };
}

/**
 * Acquire lock (for Dashboard server)
 */
export async function acquireServerLock() {
  if (fs.existsSync(SERVER_LOCK_FILE)) {
    try {
      const oldPid = parseInt(fs.readFileSync(SERVER_LOCK_FILE, "utf-8").trim());

      if (isProcessAlive(oldPid)) {
        return {
          success: false,
          message: `❌ Dashboard server already running (PID: ${oldPid})`,
          pid: oldPid,
        };
      } else {
        console.log(`🧟 Found zombie server process (PID: ${oldPid}). Cleaning up...`);
        await killProcess(oldPid);
        fs.unlinkSync(SERVER_LOCK_FILE);
      }
    } catch (e) {
      console.warn(`⚠️  Error reading lock file: ${e.message}`);
      fs.unlinkSync(SERVER_LOCK_FILE);
    }
  }

  const currentPid = process.pid;
  fs.writeFileSync(SERVER_LOCK_FILE, String(currentPid));

  console.log(`✅ Server lock acquired (PID: ${currentPid})`);

  return {
    success: true,
    message: `Server lock acquired (PID: ${currentPid})`,
    pid: currentPid,
  };
}

/**
 * Release lock on exit
 */
export function releaseBotLock() {
  try {
    if (fs.existsSync(BOT_LOCK_FILE)) {
      const lockedPid = parseInt(fs.readFileSync(BOT_LOCK_FILE, "utf-8").trim());
      if (lockedPid === process.pid) {
        fs.unlinkSync(BOT_LOCK_FILE);
        console.log(`🔓 Bot lock released`);
      } else {
        console.log(`🔒 Bot lock kept for PID ${lockedPid}; current PID is ${process.pid}`);
      }
    }
  } catch (e) {
    console.warn(`⚠️  Could not release bot lock: ${e.message}`);
  }
}

export function releaseServerLock() {
  try {
    if (fs.existsSync(SERVER_LOCK_FILE)) {
      const lockedPid = parseInt(fs.readFileSync(SERVER_LOCK_FILE, "utf-8").trim());
      if (lockedPid === process.pid) {
        fs.unlinkSync(SERVER_LOCK_FILE);
        console.log(`🔓 Server lock released`);
      } else {
        console.log(`🔒 Server lock kept for PID ${lockedPid}; current PID is ${process.pid}`);
      }
    }
  } catch (e) {
    console.warn(`⚠️  Could not release server lock: ${e.message}`);
  }
}

/**
 * Get current bot process info
 */
export function getBotProcessInfo() {
  if (!fs.existsSync(BOT_LOCK_FILE)) {
    return { running: false, pid: null };
  }

  try {
    const pid = parseInt(fs.readFileSync(BOT_LOCK_FILE, "utf-8").trim());
    return {
      running: isProcessAlive(pid),
      pid: pid,
    };
  } catch (e) {
    return { running: false, pid: null };
  }
}

/**
 * Get current server process info
 */
export function getServerProcessInfo() {
  if (!fs.existsSync(SERVER_LOCK_FILE)) {
    return { running: false, pid: null };
  }

  try {
    const pid = parseInt(fs.readFileSync(SERVER_LOCK_FILE, "utf-8").trim());
    return {
      running: isProcessAlive(pid),
      pid: pid,
    };
  } catch (e) {
    return { running: false, pid: null };
  }
}

export default {
  acquireBotLock,
  acquireServerLock,
  releaseBotLock,
  releaseServerLock,
  getBotProcessInfo,
  getServerProcessInfo,
};
