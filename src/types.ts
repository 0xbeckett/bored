/**
 * Run of Show's implementation-free shared vocabulary.
 *
 * This file is the contract from DESIGN.md §§3.2, 4.2, 4.4, and 6.2.
 * Keep its closed unions closed: new workflow concepts require a design revision.
 */

export type NodeId = string;
export type TaskRef = string;
export type SeatKey = string;
export type Path = string;
export type BranchRef = string;
export type Sha = string;
export type ArtifactRef = string;

/** Existing cast shape (§3.2), unchanged by Run of Show. */
export interface HarnessSpec {
  harness: "claude" | "codex" | "pi";
  model?: string;
  effort: "low" | "medium" | "high" | "xhigh";
}

/** Per-run overrides; defaults and floors are defined by §6.1. */
export interface SuperviseSpec {
  /** Default 90 seconds; floor 30. */
  leaseS?: number;
  /** Default 2 quiet windows; floor 1. */
  quietStrikes?: number;
  /** Default 1.5 times the cast envelope wall clock. */
  overrunFactor?: number;
  /** Default 300 seconds. */
  checkpointS?: number;
  /** Default 60 seconds from spawn to readiness. */
  readyS?: number;
}

export interface FlowSpec {
  version: 1;
  entry: NodeId;
  nodes: Record<NodeId, FlowNode>;
  budget?: {
    maxConcurrent?: number;
    usd?: number;
    wallClockS?: number;
  };
  supervise?: SuperviseSpec;
}

/** The closed node algebra (§3.2). */
export type FlowNode = WorkerNode | GateNode | FanoutNode | JoinNode;

export interface WorkerNode {
  kind: "worker";
  cast: HarnessSpec;
  brief?: string;
  artifact?: string;
  onPass: NodeId | "done";
  onFail: NodeId | "park";
  maxVisits?: number;
  retries?: number;
}

export interface GateNode {
  kind: "gate";
  by: "human" | { cast: HarnessSpec; rubric: string };
  onPass: NodeId | "done";
  onFail: NodeId | "park";
  maxFails?: number;
}

export interface FanoutNode {
  kind: "fanout";
  arms: { cast: HarnessSpec; brief?: string }[];
  isolation: "worktree-each" | "shared";
  join: NodeId;
}

export interface JoinNode {
  kind: "join";
  strategy: "all-merge" | "first" | "quorum" | { judge: HarnessSpec };
  quorumK?: number;
  onPass: NodeId | "done";
  onFail: NodeId | "park";
}

export interface DoneSignal {
  status: "complete" | "blocked" | "partial";
  summary: string;
  filesChanged: string[];
  checksRun?: string[];
  blockedReason?: string;
}

export interface TokenUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheCreate: number;
}

export interface Receipt {
  accepted: "delivered" | "queued" | "will-restart" | "dropped";
  at: number;
}

export interface Steer {
  text: string;
  at: string;
}

export interface StageManifest {
  run: TaskRef;
  node: NodeId;
  kind: FlowNode["kind"];
  arm?: number;
  visit: { n: number; maxVisits: number; retriesLeft: number };
  position: {
    upstream: { node: NodeId; status: "passed" | "failed"; artifact?: ArtifactRef; summary?: string }[];
    downstream: string[];
  };
  workspace: { worktree: Path; branch: BranchRef; baseSha: Sha; scope: string[] };
  criteria: string[];
  budget: { envelope: { turnCap: number; wallClockS: number }; runRemainingUsd?: number };
  handshake: { readyBy: string; readyVerb: string; refuseVerb: string; whereami: string };
}

export type WorkerEvent =
  | { kind: "session_started"; sessionId: string; model: string; ts: number }
  | { kind: "worker_ready"; ts: number }
  | { kind: "turn_completed"; usage: TokenUsage; ts: number }
  | { kind: "file_change"; paths: string[]; ts: number }
  | { kind: "checkpoint"; sha: Sha; ts: number }
  | { kind: "stalled"; idleMs: number; ts: number }
  | { kind: "finished"; status: "success" | "error"; subtype: string; ts: number };

export interface FlowRun {
  taskRef: TaskRef;
  spec: FlowSpec;
  status: "running" | "parked" | "done" | "cancelled";
  cursors: Cursor[];
  visits: Record<NodeId, number>;
  parked?: { node: NodeId; reason: string; since: string };
  spend: { usd: number; byNode: Record<NodeId, number> };
  leases: Record<SeatKey, { renewedAt: string; state: "live" | "quiet" | "expired" }>;
}

export interface Cursor {
  node: NodeId;
  arm?: number;
  workerId?: string;
  branch?: BranchRef;
}

/** §6.2's closed alarm vocabulary. */
export type Alarm =
  | { type: "stall"; seat: SeatKey; idleS: number; strikes: number }
  | { type: "overrun"; seat: SeatKey; elapsedS: number; envelopeS: number }
  | { type: "ready_timeout"; seat: SeatKey; waitedS: number }
  | { type: "refused"; seat: SeatKey; expected: WorkerEnvironment; observed: ObservedEnvironment }
  | { type: "silent_exit"; seat: SeatKey; exitCode?: number }
  | { type: "hard_cap"; seat: SeatKey; elapsedS: number }
  | { type: "budget_80"; spendUsd: number; budgetUsd: number }
  | { type: "budget_hit"; ceiling: BudgetCeiling; spendUsd: number }
  | { type: "join_starved"; node: NodeId; arm: number; waitedS: number }
  | { type: "mirror_lag"; lagS: number };

export interface WorkerEnvironment {
  worktree: Path;
  branch: BranchRef;
  baseSha: Sha;
}

export interface ObservedEnvironment {
  worktree: Path;
  branch: BranchRef;
  sha: Sha;
}

export type BudgetCeiling = "maxConcurrent" | "usd" | "wallClockS";

/**
 * What the engine exposes to the concierge and CLI (§4.2).
 * onSignal is the only workflow-advancing input.
 */
export interface StageManager {
  open(ref: TaskRef, spec: FlowSpec): FlowRun;
  onSignal(ref: TaskRef, node: NodeId, arm: number | null, signal: DoneSignal): void;
  onAlarm(ref: TaskRef, alarm: Alarm): void;
  nudge(ref: TaskRef, text: string, node?: NodeId): Receipt;
  pause(ref: TaskRef): void;
  resume(ref: TaskRef, grant?: { extraVisits?: number }): void;
  cancel(ref: TaskRef): void;
}

/** What the Stage Manager asks for when it wants a seat filled (§4.2). */
export interface SeatRequest {
  ref: TaskRef;
  node: NodeId;
  visit: number;
  arm?: number;
  cast: HarnessSpec;
  worktree: Path;
  branch: BranchRef;
  baseSha: Sha;
  briefParts: {
    body: string;
    criteria: string[];
    nodeBrief?: string;
    priorArtifacts: ArtifactRef[];
    steers: Steer[];
  };
  manifest: StageManifest;
  envelope: { turnCap: number; wallClockS: number };
}

/** What a live worker looks like from inside the engine (§4.2). */
export interface WorkerHandle {
  events: AsyncIterable<WorkerEvent>;
  nudge(text: string): Receipt;
  abort(reason: string): Promise<Sha>;
  telemetry(): { turns: number; toolCalls: number; tokens: TokenUsage; wallClockS: number };
}

export interface RunTotals {
  usd: number;
  seats: number;
  wallClockS: number;
}

/**
 * §4.4's closed durable event vocabulary. There are exactly twenty members.
 * The `type` field is the discriminator used by the fold and the Herald.
 */
export type RunEvent =
  | { type: "run_opened"; spec: FlowSpec; originChannel: string }
  | { type: "node_entered"; node: NodeId; visit: number; arm?: number }
  | { type: "seat_spawned"; seat: SeatKey; cast: HarnessSpec; worktree: Path; branch: BranchRef; baseSha: Sha }
  | { type: "worker_ready"; seat: SeatKey; manifestHash: string; observed: ObservedEnvironment }
  | { type: "worker_refused"; seat: SeatKey; expected: WorkerEnvironment; observed: ObservedEnvironment }
  | { type: "progress_noted"; seat: SeatKey; turns: number; filesTouched: string[]; tokens: TokenUsage }
  | { type: "checkpoint_committed"; seat: SeatKey; sha: Sha }
  | { type: "signal_received"; node: NodeId; arm: number | null; status: DoneSignal["status"]; summary: string; subtype?: string }
  | { type: "edge_taken"; from: NodeId; to: NodeId | "done" | "park"; why: "pass" | "fail" | "retry" }
  | { type: "gate_decided"; node: NodeId; by: "human" | "model"; verdict: "pass" | "fail"; rubricScore?: number }
  | { type: "arm_joined"; node: NodeId; arm: number; branch: BranchRef; status: DoneSignal["status"] }
  | { type: "join_resolved"; node: NodeId; strategy: JoinNode["strategy"]; winner?: number; mergeOrder?: number[]; votes?: Record<number, "pass" | "fail"> }
  | { type: "alarm_raised"; alarm: Alarm; evidence: string }
  | { type: "alarm_cleared"; alarm: Alarm; evidence: string }
  | { type: "nudge_delivered"; receipt: Receipt; target: SeatKey }
  | { type: "parked"; node: NodeId; reason: string }
  | { type: "resumed"; node: NodeId; reason: string; grant?: { extraVisits?: number } }
  | { type: "budget_hit"; ceiling: BudgetCeiling; spendUsd: number }
  | { type: "run_done"; outcome: DoneSignal["status"]; totals: RunTotals }
  | { type: "run_cancelled"; outcome: "cancelled"; totals: RunTotals };
