/**
 * hardware-detector.js — Detect local machine hardware & recommend LLMs
 * Runs shell commands to get: OS, CPU, GPU, RAM, free disk
 * Returns: three LLM recommendations (COMFORTABLE, BALANCED, STRETCH)
 */

import { execSync } from "child_process";
import os from "os";

// Tier map: EIM (GB) -> tier T0-T9
const TIER_MAP = [
  { min: 0, max: 6, tier: "T0", name: "Tiny" },
  { min: 6, max: 10, tier: "T1", name: "Small" },
  { min: 10, max: 15, tier: "T2", name: "Standard" },
  { min: 15, max: 21, tier: "T3", name: "Comfortable" },
  { min: 21, max: 29, tier: "T4", name: "Good" },
  { min: 29, max: 41, tier: "T5", name: "Great" },
  { min: 41, max: 66, tier: "T6", name: "Excellent" },
  { min: 66, max: 96, tier: "T7", name: "Premium" },
  { min: 96, max: 151, tier: "T8", name: "Studio" },
  { min: 151, max: Infinity, tier: "T9", name: "Beast" },
];

// Model library (AA Intelligence Index snapshot 2026-11-05)
const MODELS = {
  T0: {
    comfortable: { name: "Llama 3.2 3B", quant: "Q4", size: 2, score: 0, speed: "Slow" },
    balanced: { name: "Qwen3 4B", quant: "Q4", size: 2.4, score: 0, speed: "Slow" },
    stretch: { name: "Nemotron Nano 9B", quant: "Q2", size: 3, score: 15, speed: "Painful" },
  },
  T1: {
    comfortable: { name: "Llama 3.2 8B", quant: "Q4", size: 4.8, score: 18, speed: "Usable" },
    balanced: { name: "Nemotron Nano 9B", quant: "Q4", size: 5.4, score: 15, speed: "Usable" },
    stretch: { name: "Qwen3.5 9B", quant: "Q4", size: 5.4, score: 27, speed: "Usable" },
  },
  T2: {
    comfortable: { name: "Qwen3.5 9B", quant: "Q8", size: 10.8, score: 27, speed: "Fast" },
    balanced: { name: "gpt-oss-20B", quant: "MXFP4", size: 11, score: 24, speed: "Usable" },
    stretch: { name: "Gemma 4 27B", quant: "Q4", size: 16.2, score: 39, speed: "Usable" },
  },
  T3: {
    comfortable: { name: "gpt-oss-20B", quant: "MXFP4", size: 11, score: 24, speed: "Usable" },
    balanced: { name: "Qwen3.6-27B", quant: "Q4", size: 16.2, score: 37, speed: "Fast" },
    stretch: { name: "Qwen3.6-35B-A3B", quant: "Q4", size: 21, score: 43, speed: "Usable" },
  },
  T4: {
    comfortable: { name: "Qwen3.6-27B", quant: "Q5", size: 20.25, score: 37, speed: "Fast" },
    balanced: { name: "Qwen3.6-35B-A3B", quant: "Q4", size: 21, score: 43, speed: "Fast" },
    stretch: { name: "Gemma 4 31B", quant: "Q4", size: 18.6, score: 39, speed: "Usable" },
  },
  T5: {
    comfortable: { name: "Gemma 4 31B", quant: "Q5", size: 23.25, score: 39, speed: "Fast" },
    balanced: { name: "Qwen3.6-35B-A3B", quant: "Q6", size: 28, score: 43, speed: "Fast" },
    stretch: { name: "Qwen3.6-27B", quant: "Q8", size: 32.4, score: 37, speed: "Usable" },
  },
  T6: {
    comfortable: { name: "Qwen3.6-35B-A3B", quant: "Q6", size: 28, score: 43, speed: "Fast" },
    balanced: { name: "gpt-oss-120B", quant: "MXFP4", size: 63, score: 33, speed: "Usable" },
    stretch: { name: "Nemotron 3 Super", quant: "Q4", size: 53, score: 36, speed: "Slow" },
  },
  T7: {
    comfortable: { name: "gpt-oss-120B", quant: "MXFP4", size: 63, score: 33, speed: "Usable" },
    balanced: { name: "Qwen3.5-122B-A10B", quant: "Q4", size: 75, score: 42, speed: "Slow" },
    stretch: { name: "gpt-oss-120B", quant: "Q8", size: 99, score: 33, speed: "Painful" },
  },
  T8: {
    comfortable: { name: "Qwen3.5-122B-A10B", quant: "Q4", size: 75, score: 42, speed: "Slow" },
    balanced: { name: "Qwen3.5-122B-A10B", quant: "Q6", size: 112, score: 42, speed: "Usable" },
    stretch: { name: "Mistral Medium 3.5", quant: "MXFP4", size: 140, score: 39, speed: "Slow" },
  },
  T9: {
    comfortable: { name: "Qwen3.5-122B-A10B", quant: "Q6", size: 112, score: 42, speed: "Usable" },
    balanced: { name: "Qwen3.5-397B-A17B", quant: "Q4", size: 244, score: 50, speed: "Slow" },
    stretch: { name: "Qwen3.5-397B-A17B", quant: "Q4", size: 244, score: 50, speed: "Slow" },
  },
};

function run(cmd) {
  try {
    return execSync(cmd, { encoding: "utf-8", timeout: 5000 }).trim();
  } catch (e) {
    return null;
  }
}

async function detectHardware() {
  const result = {
    os: null,
    cpu: null,
    gpu: null,
    vram: null,
    ram: null,
    freeDisk: null,
    eim: null,
    tier: null,
  };

  // Detect OS
  const platform = os.platform();
  if (platform === "darwin") {
    result.os = "macOS (Apple Silicon)";

    // macOS hardware detection
    result.cpu = run("sysctl -n machdep.cpu.brand_string") || "Apple Silicon";
    result.ram = parseFloat(run("sysctl -n hw.memsize | awk '{printf \"%.0f\", $1/1073741824}'")) || 8;

    // Free disk on home volume
    const dfOut = run("df -h ~ | tail -1");
    if (dfOut) {
      const parts = dfOut.split(/\s+/);
      result.freeDisk = parseFloat(parts[3]) || 50;
    }

    // GPU: unified memory on Apple Silicon
    result.gpu = `Apple M-series, ${result.ram} GB unified`;
    result.vram = result.ram * 0.75; // 75% default cap

  } else if (platform === "linux") {
    result.os = "Linux";
    result.cpu = run("lscpu | grep 'Model name' | cut -d: -f2") || "Unknown CPU";

    // Check for NVIDIA GPU
    const nvidiaCheck = run("nvidia-smi --query-gpu=name,memory.total --format=csv,noheader");
    if (nvidiaCheck) {
      const parts = nvidiaCheck.split(",");
      result.gpu = parts[0].trim();
      result.vram = parseFloat(parts[1].trim()) / 1024;
    } else {
      // Check for AMD GPU
      const amdCheck = run("rocm-smi --showproductname 2>/dev/null");
      if (amdCheck) {
        result.gpu = amdCheck.split("\n")[1] || "AMD GPU";
        const vramLine = run("rocm-smi --showmeminfo vram 2>/dev/null");
        if (vramLine) {
          result.vram = parseFloat(vramLine.split("\n")[1]) / 1024 || 8;
        }
      } else {
        result.gpu = "Integrated GPU / CPU-only";
        result.vram = null;
      }
    }

    result.ram = parseFloat(run("grep MemTotal /proc/meminfo | awk '{printf \"%.0f\", $2/1048576}'")) || 8;

    // Free disk
    const dfOut = run("df -h ~ | tail -1");
    if (dfOut) {
      const parts = dfOut.split(/\s+/);
      result.freeDisk = parseFloat(parts[3]) || 100;
    }

  } else if (platform === "win32") {
    result.os = "Windows";

    // PowerShell commands (Windows)
    try {
      const gpu = run(`powershell -Command "Get-CimInstance Win32_VideoController | Select-Object Name, @{n='VRAM_GB';e={[math]::Round($_.AdapterRAM/1GB,1)}} | Format-Table -HideTableHeaders"`);
      if (gpu) {
        const lines = gpu.split("\n").filter(l => l.trim());
        if (lines.length > 0) {
          const parts = lines[0].split(/\s+/);
          result.gpu = parts.slice(0, -1).join(" ");
          result.vram = parseFloat(parts[parts.length - 1]);
        }
      }
    } catch (e) {
      result.gpu = "Unknown GPU";
    }

    result.ram = parseFloat(run(`powershell -Command "[math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 0)"`)) || 8;
    result.cpu = run(`powershell -Command "(Get-CimInstance Win32_Processor).Name"`) || "Unknown CPU";

    // Free disk C:
    const freeGb = run(`powershell -Command "[math]::Round((Get-PSDrive C).Free/1GB,1)"`);
    result.freeDisk = parseFloat(freeGb) || 100;
  }

  // Compute EIM (Effective Inference Memory)
  if (result.vram) {
    result.eim = result.vram;
  } else if (result.ram) {
    result.eim = result.ram * 0.5;
  }

  // Map to tier
  if (result.eim) {
    const tier = TIER_MAP.find(t => result.eim >= t.min && result.eim < t.max);
    result.tier = tier?.tier || "T0";
  }

  return result;
}

export async function getRecommendations() {
  const hw = await detectHardware();

  if (!hw.tier || !MODELS[hw.tier]) {
    hw.tier = "T2"; // Fallback
  }

  const models = MODELS[hw.tier];

  // Calculate prev/next tiers for comfort/stretch
  const tierIndex = Object.keys(TIER_MAP).findIndex(t => TIER_MAP[t].tier === hw.tier);
  const prevTier = tierIndex > 0 ? TIER_MAP[tierIndex - 1].tier : hw.tier;
  const nextTier = tierIndex < TIER_MAP.length - 1 ? TIER_MAP[tierIndex + 1].tier : hw.tier;

  const comfortable = MODELS[prevTier]?.balanced || models.comfortable;
  const balanced = models.balanced;
  const stretch = MODELS[nextTier]?.balanced || models.stretch;

  const output = `
HARDWARE DETECTED
─────────────────
OS:         ${hw.os}
CPU:        ${hw.cpu}
GPU:        ${hw.gpu || "N/A"}${hw.vram ? ` (${hw.vram.toFixed(1)} GB)` : ""}
RAM:        ${hw.ram?.toFixed(1) || "??"} GB
Free disk:  ${hw.freeDisk?.toFixed(1) || "??"} GB
EIM:        ${hw.eim?.toFixed(1) || "??"} GB  →  Tier ${hw.tier}

RECOMMENDATIONS
───────────────

[1] COMFORTABLE — ${comfortable.name} @ ${comfortable.quant}
    AA Score: ${comfortable.score}   Size: ${comfortable.size.toFixed(1)} GB   Speed: ${comfortable.speed}
    Why: Best balance of speed and quality for your machine.
    Install: ollama run ${comfortable.name.toLowerCase().replace(/[.\s-]/g, "")}

[2] BALANCED — ${balanced.name} @ ${balanced.quant}
    AA Score: ${balanced.score}   Size: ${balanced.size.toFixed(1)} GB   Speed: ${balanced.speed}
    Why: Highest-quality model that fits cleanly.
    Install: ollama run ${balanced.name.toLowerCase().replace(/[.\s-]/g, "")}

[3] STRETCH — ${stretch.name} @ ${stretch.quant}
    AA Score: ${stretch.score}   Size: ${stretch.size.toFixed(1)} GB   Speed: ${stretch.speed}
    Why: Best possible model; may be slow due to RAM offload.
    Install: ollama run ${stretch.name.toLowerCase().replace(/[.\s-]/g, "")}

NOTES
─────
- All picks based on AA Intelligence Index (snapshot 11-05-2026)
- MoE models cost total params VRAM but run at active params speed
- KV cache grows with context length (separate from weight memory)
- At Q4_K_M or higher for best reasoning quality
`;

  return {
    ok: true,
    verified: false,
    message: output.trim(),
    data: { hardware: hw, recommendations: { comfortable, balanced, stretch } },
  };
}
