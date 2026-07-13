import { describe, expectTypeOf, it } from "vitest";

import type { Alarm, FlowNode, RunEvent } from "../src/types.js";

describe("shared type contracts", () => {
  it("keeps the node algebra and event vocabulary closed", () => {
    expectTypeOf<FlowNode["kind"]>().toEqualTypeOf<"worker" | "gate" | "fanout" | "join">();
    expectTypeOf<RunEvent["type"]>().toEqualTypeOf<
      | "run_opened"
      | "node_entered"
      | "seat_spawned"
      | "worker_ready"
      | "worker_refused"
      | "progress_noted"
      | "checkpoint_committed"
      | "signal_received"
      | "edge_taken"
      | "gate_decided"
      | "arm_joined"
      | "join_resolved"
      | "alarm_raised"
      | "alarm_cleared"
      | "nudge_delivered"
      | "parked"
      | "resumed"
      | "budget_hit"
      | "run_done"
      | "run_cancelled"
    >();
    expectTypeOf<Alarm["type"]>().toEqualTypeOf<
      | "stall"
      | "overrun"
      | "ready_timeout"
      | "refused"
      | "silent_exit"
      | "hard_cap"
      | "budget_80"
      | "budget_hit"
      | "join_starved"
      | "mirror_lag"
    >();
  });
});
