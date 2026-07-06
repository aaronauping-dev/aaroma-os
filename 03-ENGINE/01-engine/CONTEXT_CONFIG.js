// Context paths — resolved relative to the system root.
// Set SYSTEM_ROOT in your .env to point at your own copy of the system;
// it defaults to ~/Aaron-System.
import path from 'path';

const ROOT = process.env.SYSTEM_ROOT
  || path.join(process.env.HOME || '', 'Aaron-System');

export const CONTEXT_PATHS = {
  // Main context location
  contextRoot: path.join(ROOT, '02-CONTEXT'),

  // Key files agent reads first
  agentInstructions: path.join(ROOT, '02-CONTEXT/AGENT-MAP.md'),
  startHere: path.join(ROOT, '02-CONTEXT/START-HERE.md'),

  // Your identity & domains
  identity: path.join(ROOT, '02-CONTEXT/01-me/00-identity'),
  kennisbase: path.join(ROOT, '02-CONTEXT/01-me/01-knowledge-base'),
  agentState: path.join(ROOT, '02-CONTEXT/01-me/data'),
  systemAgents: path.join(ROOT, '02-CONTEXT/01-me/02-system-agents'),

  // Projects (active work)
  projects: path.join(ROOT, '02-CONTEXT/09-projects'),

  // Data layer
  dataRoot: path.join(ROOT, '01-DATA')
};

export const getBridgeFile = () => {
  return `${CONTEXT_PATHS.agentState}/biblioteca-context.json`;
};

export const getRouterFile = () => {
  return `${CONTEXT_PATHS.systemAgents}/route-intent.md`;
};
