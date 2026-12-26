(function(){"use strict";const I={"predict-input":{filename:"predict.js",functionName:"predictPosition",starter:`function predictPosition(predicted, input, speed) {
  // predicted: { x, y } — where the client thinks it is right now
  // input:     { x, y } — one of -1, 0, 1 for each axis
  // speed:     number  — pixels to move this step
  // Return a NEW { x, y } for this step. Don't change \`predicted\`.

  // TODO: apply the player's input immediately.
  return { x: predicted.x, y: predicted.y };
}
`,solution:`function predictPosition(predicted, input, speed) {
  let dx = input.x;
  let dy = input.y;
  const length = Math.hypot(dx, dy);

  // Normalize diagonals so (1, 1) moves at the same speed as (1, 0).
  if (length > 0) {
    dx /= length;
    dy /= length;
  }

  // Never mutate the caller's state: return a fresh position.
  return {
    x: predicted.x + dx * speed,
    y: predicted.y + dy * speed,
  };
}
`,checks:[{id:"moves",label:"Moves immediately on input"},{id:"diagonal",label:"Normalizes diagonal input"},{id:"pure",label:"Zero input is a no-op, and inputs stay pure"}],passSummary:"Your predicted position now responds on the very next frame, every direction costs the same 4 px, and the function returns fresh state. That is the client half of prediction.",failSummary:"Some checks failed. Compare the expected and actual outputs below, then adjust the math."},"reconcile-and-replay":{filename:"reconcile.js",functionName:"reconcile",starter:`// The server moves exactly like this. Use it when replaying pending inputs.
function applyInput(pos, input, speed) {
  const length = Math.hypot(input.x, input.y) || 1;
  return {
    x: pos.x + (input.x / length) * speed,
    y: pos.y + (input.y / length) * speed,
  };
}

function reconcile(snapshot, pendingInputs, speed) {
  // snapshot:      { x, y, ackSeq } — authoritative server state. ackSeq is inclusive.
  // pendingInputs: [{ seq, x, y }, ...] — inputs the client has sent, oldest first.
  //                Some may already be acknowledged; check each seq against ackSeq.
  // speed:         pixels per input step.
  // Return the corrected predicted position { x, y }.
  // Don't mutate snapshot or pendingInputs.

  // TODO: start from the snapshot, then replay what the server hasn't seen.
  return { x: snapshot.x, y: snapshot.y };
}
`,solution:`// The server moves exactly like this. Use it when replaying pending inputs.
function applyInput(pos, input, speed) {
  const length = Math.hypot(input.x, input.y) || 1;
  return {
    x: pos.x + (input.x / length) * speed,
    y: pos.y + (input.y / length) * speed,
  };
}

function reconcile(snapshot, pendingInputs, speed) {
  // Start from the server's truth as of snapshot.ackSeq.
  let pos = { x: snapshot.x, y: snapshot.y };

  // Replay only the inputs the server has not processed yet.
  for (const input of pendingInputs) {
    if (input.seq > snapshot.ackSeq) {
      pos = applyInput(pos, input, speed);
    }
  }

  return pos;
}
`,checks:[{id:"trust",label:"Trusts the snapshot when nothing is pending"},{id:"replay",label:"Skips acknowledged inputs and replays the rest"},{id:"loop",label:"No snap-back with delayed snapshots (no loss)"},{id:"loss",label:"Stays in sync when one input is dropped"}],passSummary:"Snapshots now correct the client without erasing pending moves. With no loss the correction is invisible; when an input drops, you snap back by exactly one step and resync. That is reconciliation.",failSummary:"Some checks failed. Read the failure details carefully — the closed-loop checks show how much the player would visibly snap back."},"feel-the-lag-fix":{filename:"client-fix.js",functionName:"predictPosition",starter:`// Client prediction: the dot is currently drawn at the server's last position.
// position: { x, y } — where the client currently draws the local player.
// input:    { x, y } — this step's direction, already normalized.
// speed:    pixels to move in one input step.
function predictPosition(position, input, speed) {
  // TODO: move immediately by applying this step's input.
  return { x: position.x, y: position.y };
}

// Remote interpolation: how far in the past should remote snapshots render?
// 0 draws the newest snapshot (choppy). Pick a small buffer in milliseconds.
const INTERPOLATION_DELAY_MS = 0;
`,solution:`function predictPosition(position, input, speed) {
  return {
    x: position.x + input.x * speed,
    y: position.y + input.y * speed,
  };
}

// 100 ms gives the renderer room to slide between two 20 Hz snapshots even
// when one arrives late or is dropped.
const INTERPOLATION_DELAY_MS = 100;
`,checks:[{id:"predict",label:"predictPosition() moves immediately from the local position"},{id:"buffer",label:"INTERPOLATION_DELAY_MS is a sensible buffer (60–150 ms)"}],passSummary:"Your client now moves locally on the same step as your input and renders remote snapshots slightly in the past. Go back to the arena, collect three orbs with your fix applied, and compare the input delay.",failSummary:"The client fix is not complete yet. Read the output, adjust the prediction function or the interpolation buffer, and press Apply & test again."},"tick-rate-fix":{filename:"rate.js",functionName:"bandwidthKBps",starter:`// Every snapshot is 56 bytes. Bandwidth = snapshot rate × bytes per snapshot.
// 1 KB = 1024 bytes.
function bandwidthKBps(rateHz) {
  // TODO: convert snapshots per second into kilobytes per second.
  return 0;
}

// Pick the snapshot rate the server will send.
// The runner needs smoothness >= 92, and bandwidth must stay <= 2.75 KB/s.
const SNAPSHOT_RATE_HZ = 10;
`,solution:`function bandwidthKBps(rateHz) {
  return (rateHz * 56) / 1024;
}

// 45 Hz: smoothness 94.7, bandwidth 2.46 KB/s. Anything from 40 to 50 Hz
// satisfies both targets.
const SNAPSHOT_RATE_HZ = 45;
`,checks:[{id:"bandwidth",label:"bandwidthKBps() converts snapshot rate to KB/s"},{id:"smoothness",label:"SNAPSHOT_RATE_HZ keeps smoothness ≥ 92"},{id:"budget",label:"SNAPSHOT_RATE_HZ stays within 2.75 KB/s"}],passSummary:"Your bandwidth function and your chosen snapshot rate both work. You found the overlap where the runner is smooth enough and the bytes fit the budget.",failSummary:"Some checks failed. Read the output, fix bandwidthKBps() if needed, and try a different SNAPSHOT_RATE_HZ."},"interpolation-fix":{filename:"interpolate.js",functionName:"shouldHoldFrame",starter:`// The client renders remote players slightly in the past so it has two
// snapshots to interpolate between. Snapshots arrive every 50 ms, jitter can
// add up to 40 ms, and 4% of packets are dropped.
// Pick a buffer in milliseconds that stays smooth without adding too much delay.
const INTERPOLATION_DELAY_MS = 20;

// Mirror the client's buffer logic: should the renderer hold its last frame?
// playheadMs:      the server time currently being drawn.
// latestArrivedMs: the server time of the newest snapshot that has arrived.
// Return true when the playhead has outrun the data we actually have.
function shouldHoldFrame(playheadMs, latestArrivedMs) {
  // TODO: when does the playhead need to wait for more snapshots?
  return false;
}
`,solution:`const INTERPOLATION_DELAY_MS = 90;

function shouldHoldFrame(playheadMs, latestArrivedMs) {
  // If the moment we want to draw is newer than our newest snapshot,
  // there is nothing to interpolate toward yet: hold the last frame.
  return playheadMs > latestArrivedMs;
}
`,checks:[{id:"hold",label:"shouldHoldFrame() detects a playhead that outran its buffer"},{id:"smoothness",label:"Average smoothness ≥ 93 across 5 network seeds at your delay"},{id:"delay",label:"Added delay ≤ 110 ms"}],passSummary:"Your buffer logic and delay are both right. The playhead stays behind the newest snapshot, so late packets are hidden and remote players are only as old as the budget allows.",failSummary:"Some checks failed. Check the hold condition, then tune INTERPOLATION_DELAY_MS until the average smoothness clears 93 without crossing 110 ms."},"lag-compensation-fix":{filename:"rewind.js",functionName:"rewindWindowMs",starter:`// A client at rttMs round-trip time fires at where it sees a moving target.
// Its view is already one-way latency old, and the shot needs another one-way
// trip to reach the server.
// Return how many milliseconds the server should rewind the target.
function rewindWindowMs(rttMs) {
  // TODO: client view delay + shot flight time = ?
  return 0;
}

// A lag-switched shot aims 220 ms older than the live client view.
// Should the server let that shot count? Return true or false.
function shouldAcceptStaleShot(rttMs) {
  // TODO: is old aim fair?
  return true;
}
`,solution:`function rewindWindowMs(rttMs) {
  // Client view (one-way old) + shot flight (one-way) = one full round trip.
  return rttMs;
}

function shouldAcceptStaleShot(rttMs) {
  // Rewinding only the round trip lands fair shots and rejects stale aim.
  return false;
}
`,checks:[{id:"rewind",label:"rewindWindowMs(rtt) rewinds the full round trip"},{id:"fair",label:"Fair shots hit ≥ 11 of 12 at your window"},{id:"stale",label:"Stale (lag-switched) shots blocked: 6 of 6"},{id:"policy",label:"shouldAcceptStaleShot() rejects stale aim"}],passSummary:"You rewind by one full round trip and no further. Fair shots land where the shooter aimed, and stale lag-switched aim is rejected.",failSummary:"Some checks failed. Work out how far the server’s “now” is ahead of the view the shooter aimed at, and check the stale-shot policy."},"rubber-band-fix":{filename:"snapshot-handler.js",functionName:"onSnapshot",starter:`// From the trace: the client predicts with its own speed, and each snapshot
// overwrites local with snapshot.x. Make prediction match the server and
// rebuild local from the authoritative snapshot plus pending inputs.

const CLIENT_SPEED = 8; // TODO: match the server's +4 px per acknowledged input.

function onSnapshot(snapshot, local, pendingInputs) {
  // snapshot: { x, y, ackSeq } — authoritative; ackSeq is inclusive.
  // local:    { x, y } — the client's predicted position before this snapshot.
  // pendingInputs: every input sent so far, oldest first: { seq, dx, dy }.
  // Return the corrected predicted position { x, y }.
  // TODO: start at the snapshot, then replay inputs the server has not seen.

  local.x = snapshot.x;
  local.y = snapshot.y;
  return local;
}
`,solution:`const CLIENT_SPEED = 4;

function onSnapshot(snapshot, local, pendingInputs) {
  let x = snapshot.x;
  let y = snapshot.y;

  for (const input of pendingInputs) {
    if (input.seq > snapshot.ackSeq) {
      x += input.dx * CLIENT_SPEED;
      y += input.dy * CLIENT_SPEED;
    }
  }

  return { x, y };
}
`,checks:[{id:"speed",label:"CLIENT_SPEED matches the server (4 px per input)"},{id:"handler",label:"onSnapshot() rebuilds local from the snapshot + pending inputs"},{id:"loop",label:"Closed loop: zero snap-back with 0% loss"}],passSummary:"Both bugs are gone: prediction uses the server’s 4 px step, and every snapshot rebuilds from the snapshot plus only the unacknowledged inputs. The sawtooth disappears.",failSummary:"Some checks failed. Match CLIENT_SPEED to the server, then replay pending inputs with seq > ackSeq on top of the snapshot."},"network-diagnosis":{filename:"lag-budget.js",functionName:"lagBudget",starter:`// "Lag" is a symptom, not a diagnosis. Work out how much delay this sample
// adds on top of the raw network round trip.
//
//   client frame cost = max(0, 1000 / clientFps - 1000 / 60)
//   server tick wait  = 1000 / serverHz
//   snapshot interval = 1000 / snapshotHz
//   jitter buffer     = jitterMs * 2
//   input buffer      = inputBufferMs
//   server hitch      = serverHitchMs
//   TCP HoL stall     = tcpStallMs only when transport === "tcp" AND lossPct > 0
//
// Return the total added budget in milliseconds.
function lagBudget(sample) {
  // TODO: add the seven delay sources above.
  return 0;
}

// Classify the dominant source using these thresholds:
//   server-hitch  serverHitchMs >= 100
//   tcp-hol       TCP with loss and tcpStallMs >= 100
//   client-fps    client frame cost >= 25 ms
//   jitter        jitterMs * 2 >= 80 ms
//   otherwise     "rtt"
// If several cross their threshold, pick the largest score.
function diagnoseLag(sample) {
  // TODO: return one of 'client-fps' | 'server-hitch' | 'tcp-hol' | 'jitter' | 'rtt'.
  return 'rtt';
}
`,solution:`function lagBudget(sample) {
  const frame = Math.max(0, 1000 / sample.clientFps - 1000 / 60);
  const tick = 1000 / sample.serverHz;
  const snapshot = 1000 / sample.snapshotHz;
  const buffer = sample.inputBufferMs;
  const jitter = sample.jitterMs * 2;
  const hitch = sample.serverHitchMs;
  const tcp =
    sample.transport === 'tcp' && sample.lossPct > 0 ? sample.tcpStallMs : 0;
  return frame + tick + snapshot + buffer + jitter + hitch + tcp;
}

function diagnoseLag(sample) {
  const candidates = [
    { cause: 'server-hitch', score: sample.serverHitchMs, threshold: 100 },
    {
      cause: 'tcp-hol',
      score:
        sample.transport === 'tcp' && sample.lossPct > 0 ? sample.tcpStallMs : 0,
      threshold: 100,
    },
    {
      cause: 'client-fps',
      score: Math.max(0, 1000 / sample.clientFps - 1000 / 60),
      threshold: 25,
    },
    { cause: 'jitter', score: sample.jitterMs * 2, threshold: 80 },
  ];
  let dominant = null;
  for (const candidate of candidates) {
    if (candidate.score < candidate.threshold) continue;
    if (!dominant || candidate.score > dominant.score) dominant = candidate;
  }
  return dominant ? dominant.cause : 'rtt';
}
`,checks:[{id:"budget",label:"lagBudget() adds all seven delay sources"},{id:"causes",label:"diagnoseLag() applies each threshold and ignores UDP stalls"},{id:"tickets",label:"diagnoseLag() matches all four support tickets"}],passSummary:"Your budget function counts frame pacing, tick wait, snapshots, buffers, server hitches and TCP head-of-line stalls — and only blames the raw RTT when nothing local dominates.",failSummary:'Some checks failed. Compare the expected inputs with your output. Remember: jitter counts twice, and a TCP stall only counts when transport is "tcp" and lossPct is above 0.'},"same-inputs-same-world":{filename:"lockstep.js",functionName:"arrivesInTime",starter:`const TURN_MS = 200;

// How many turns ahead must peers schedule commands so a 320 ms jittery link
// still arrives before its turn? Keep the added input delay at or under 400 ms.
const TURN_BUFFER = 0;

// A command sent bufferTurns ahead arrives latencyMs later.
// Return true when it reaches the server before its execution turn.
function arrivesInTime(latencyMs, bufferTurns) {
  // TODO: compare latency with the scheduling window.
  return true;
}

// Speed control for lockstep: may the turn advance?
// donePeers: peers that reported "turn done"; peerCount: peers in the match.
function canAdvance(donePeers, peerCount) {
  // TODO: every peer must be done (and an empty match cannot advance).
  return true;
}
`,solution:`const TURN_MS = 200;
const TURN_BUFFER = 2;

function arrivesInTime(latencyMs, bufferTurns) {
  return latencyMs <= bufferTurns * TURN_MS;
}

function canAdvance(donePeers, peerCount) {
  return peerCount > 0 && donePeers >= peerCount;
}
`,checks:[{id:"arrives",label:"arrivesInTime() checks latency against turns × 200 ms"},{id:"buffer",label:"TURN_BUFFER covers 320 ms within a 400 ms delay budget"},{id:"control",label:"canAdvance() waits until every peer reports done"},{id:"lockstep",label:"Two peers keep identical checksums with zero stalls"}],passSummary:"Commands are scheduled two turns (400 ms) ahead, late arrivals are detected at the boundary, and speed control waits for both peers. Every turn produces the same checksum on both clients.",failSummary:"Some checks failed. Two turns at 200 ms covers up to 400 ms of latency; arrivesInTime() should allow latency <= bufferTurns * TURN_MS, and canAdvance() needs every peer plus at least one peer in the match."},"packet-channel":{filename:"input-channel.js",functionName:"buildPacket",starter:`// Redundant input packets repeat the newest inputs so one lost datagram does
// not lose an input. This lab's link drops up to two packets in a row.
const REDUNDANCY = 1;

// Build the packet for the newest input in inputs (oldest first).
// Carry the last redundancy inputs, oldest first, and do not mutate inputs.
function buildPacket(inputs, redundancy) {
  // TODO: slice the most recent inputs, copying each one.
  return { seq: inputs.length ? inputs[inputs.length - 1].seq : 0, inputs: [] };
}

// Server receiver. state is { acked, dx, dy, seen }.
// Apply each input in the packet at most once; ignore seq <= acked or already seen.
// Add dx/dy to state, then advance acked through contiguous seen sequence numbers.
// Return state.
function applyInputPacket(state, packet) {
  // TODO: apply unseen inputs, then advance the contiguous acknowledgement.
  return state;
}
`,solution:`const REDUNDANCY = 3;

function buildPacket(inputs, redundancy) {
  if (inputs.length === 0 || redundancy <= 0) return { seq: 0, inputs: [] };
  const recent = inputs.slice(-Math.min(redundancy, inputs.length));
  const copies = recent.map((input) => ({
    seq: input.seq,
    dx: input.dx,
    dy: input.dy,
  }));
  return { seq: copies[copies.length - 1].seq, inputs: copies };
}

function applyInputPacket(state, packet) {
  for (const input of packet.inputs) {
    if (input.seq <= state.acked || state.seen[input.seq]) continue;
    state.seen[input.seq] = true;
    state.dx += input.dx;
    state.dy += input.dy;
  }
  while (state.seen[state.acked + 1]) {
    state.acked += 1;
    delete state.seen[state.acked];
  }
  return state;
}
`,checks:[{id:"packet",label:"buildPacket() carries the newest inputs without mutating them"},{id:"dedupe",label:"applyInputPacket() ignores duplicates and acks contiguous inputs"},{id:"recovery",label:"REDUNDANCY survives the burst loss with the smallest payload"}],passSummary:"Each packet now carries the three newest inputs, so a two-packet burst is recovered by the next packet. The server applies every input exactly once, tolerates reordering, and only advances its ack through contiguous inputs.",failSummary:"Some checks failed. Three consecutive inputs ride in each packet, duplicates and old sequences are ignored, and acked only advances while seen[acked + 1] exists."},"game-server-lifecycle":{filename:"gameserver-reducer.js",functionName:"reduceGameServer",starter:`// Agones moves a GameServer through its lifecycle driven by the game process's
// SDK calls. Commands arrive as { type, playerId?, seconds? }.
//
// Legal transitions:
//   READY            Allocated -> Ready (reuse), clearing players; Ready stays Ready
//   ALLOCATE         Ready or Reserved -> Allocated (Allocated stays Allocated)
//   RESERVE          Ready -> Reserved
//   PLAYER_CONNECT   Allocated only; ignore duplicates and stop at 4 players
//   PLAYER_DISCONNECT Allocated only; remove the player if present
//   UNHEALTHY/CRASH  -> Unhealthy and clear players
//   EXIT/SHUTDOWN    -> Shutdown and clear players
// Unhealthy and Shutdown are terminal. Invalid commands leave state + players
// untouched. Return a new { state, players } object; don't mutate the input.
const PLAYER_CAPACITY = 4;

function reduceGameServer(server, command) {
  // TODO: implement the lifecycle transitions without corrupting state.
  return { state: server.state, players: [...server.players] };
}
`,solution:`const PLAYER_CAPACITY = 4;

function reduceGameServer(server, command) {
  const next = { state: server.state, players: [...server.players] };
  if (next.state === 'Unhealthy' || next.state === 'Shutdown') return next;

  if (command.type === 'READY') {
    if (next.state === 'Allocated') return { state: 'Ready', players: [] };
    return next;
  }

  if (command.type === 'ALLOCATE') {
    if (next.state === 'Ready' || next.state === 'Reserved') next.state = 'Allocated';
    return next;
  }

  if (command.type === 'RESERVE') {
    if (next.state === 'Ready') next.state = 'Reserved';
    return next;
  }

  if (command.type === 'PLAYER_CONNECT') {
    if (next.state !== 'Allocated' || !command.playerId) return next;
    if (next.players.includes(command.playerId)) return next;
    if (next.players.length >= PLAYER_CAPACITY) return next;
    next.players.push(command.playerId);
    return next;
  }

  if (command.type === 'PLAYER_DISCONNECT') {
    if (next.state !== 'Allocated' || !command.playerId) return next;
    next.players = next.players.filter((id) => id !== command.playerId);
    return next;
  }

  if (command.type === 'UNHEALTHY' || command.type === 'CRASH') {
    return { state: 'Unhealthy', players: [] };
  }

  if (command.type === 'EXIT' || command.type === 'SHUTDOWN') {
    return { state: 'Shutdown', players: [] };
  }

  return next;
}
`,checks:[{id:"lifecycle",label:"Ready, Reserved and Allocated transitions follow the state diagram"},{id:"terminal",label:"Unhealthy and Shutdown are terminal and clear players"},{id:"players",label:"Player lists dedupe, cap at 4, disconnect, and reset on reuse"},{id:"trace",label:"All 16 commands in the trace match Agones lifecycle rules"}],passSummary:"Your reducer follows the Agones lifecycle: Ready ↔ Reserved ↔ Allocated, player lists stay deduped and capped, reuse via READY resets the lobby, and Unhealthy/Shutdown ignore late commands.",failSummary:"Some checks failed. Check each transition against the comments: Unhealthy and Shutdown are terminal, player commands only work while Allocated, and READY on Allocated reuses the server with an empty player list."},"fleet-allocation-autoscaling":{filename:"fleet.js",functionName:"allocate",starter:`const FLEET_CAPACITY = 8;

// A fleet is an array of servers: { id, region, state, capacity, matchId }.
// Pick ONE Ready server with capacity >= request.partySize.
// Try request.selectors in order; a selector matches when its region is absent
// or equals server.region. Within the first selector that has candidates, pick
// the lowest id. Return a new fleet with that server Allocated to request.matchId.
// Never mutate the input. If nothing fits, return a copy of the fleet unchanged.
function allocate(fleet, request) {
  // TODO: search selectors in priority order, then mark the chosen server.
  return fleet.map((server) => ({ ...server }));
}

// BufferPolicy: { kind: 'absolute', size } or { kind: 'percentage', percentage }.
// Percentage buffer = ceil(allocated * percentage / 100).
// Desired total replicas = allocated + buffer, clamped to [minReplicas, maxReplicas].
function desiredReplicas(allocated, buffer, minReplicas = 0, maxReplicas = Infinity) {
  // TODO: apply the buffer and both bounds.
  return allocated;
}
`,solution:`const FLEET_CAPACITY = 8;

function allocate(fleet, request) {
  const next = fleet.map((server) => ({ ...server }));
  const selectors = request.selectors.length > 0 ? request.selectors : [{}];

  for (const selector of selectors) {
    const candidates = next
      .filter(
        (server) =>
          server.state === 'Ready' &&
          server.capacity >= request.partySize &&
          (selector.region === undefined || server.region === selector.region),
      )
      .sort((a, b) => a.id.localeCompare(b.id));

    if (candidates.length > 0) {
      const chosenId = candidates[0].id;
      return next.map((server) =>
        server.id === chosenId
          ? { ...server, state: 'Allocated', matchId: request.matchId }
          : server,
      );
    }
  }

  return next;
}

function desiredReplicas(allocated, buffer, minReplicas = 0, maxReplicas = Infinity) {
  const safeAllocated = Math.max(0, allocated);
  const bufferSize =
    buffer.kind === 'absolute'
      ? Math.max(0, buffer.size)
      : Math.ceil((safeAllocated * Math.max(0, buffer.percentage)) / 100);
  const raw = safeAllocated + bufferSize;
  const upper = Number.isFinite(maxReplicas) ? Math.max(minReplicas, maxReplicas) : raw;
  return Math.min(Math.max(raw, minReplicas), upper);
}
`,checks:[{id:"selectors",label:"allocate() respects selector priority, capacity, Ready state and lowest id"},{id:"nonbooking",label:"allocate() never double-books and leaves the input fleet untouched"},{id:"buffer",label:"desiredReplicas() handles absolute, percentage and both bounds"},{id:"simulation",label:"Burst simulation places every match with a maintained Ready buffer"}],passSummary:"Allocator and autoscaler work together: every eligible request gets a distinct Ready server in selector order, and the fleet keeps its buffer within min/max bounds through the burst.",failSummary:"Some checks failed. Walk selectors in order, only consider Ready servers with enough capacity, and compute allocated + buffer then clamp between minReplicas and maxReplicas."},"online-schema-change":{filename:"profiles.js",functionName:"readProfile",starter:`// Four app versions ride through the expand/contract rollout:
//   v1  old only:    read display_name, write display_name
//   v2  dual-write:  read display_name, write BOTH display_name + displayName
//   v3  read switch: read displayName (fall back to display_name if null), write BOTH
//   v4  new only:    read displayName, write displayName only
// Columns can be absent depending on the schema phase. Check before touching an
// old/new column; throw when a version needs a missing column. Return new rows.
function readProfile(row, appVersion) {
  // TODO: version-tolerant read across v1, v2, v3 and v4.
  throw new Error('not implemented');
}

function writeProfile(row, appVersion, name) {
  // TODO: v1 writes old; v2/v3 dual-write when old exists; v4 writes new only.
  return row;
}

// Cursor-based backfill: rows sorted by id. Scan at most limit rows whose id is
// greater than cursor (null begins at the first row). Old is the source of truth
// during backfill, so every scanned row where displayName differs from
// display_name needs { id, displayName: display_name }. Return
// { updates, nextCursor, done }. nextCursor is the last scanned id (or cursor
// when nothing was scanned); done is true when no rows remain after this batch.
function backfillBatch(rows, cursor, limit) {
  // TODO: resume after cursor, compare both columns, and report the next cursor.
  return { updates: [], nextCursor: cursor, done: true };
}
`,solution:`function readProfile(row, appVersion) {
  const hasOld = Object.prototype.hasOwnProperty.call(row, 'display_name');
  const hasNew = Object.prototype.hasOwnProperty.call(row, 'displayName');

  if (appVersion === 'v1' || appVersion === 'v2') {
    if (!hasOld) throw new Error(appVersion + ' needs display_name');
    return String(row.display_name ?? '');
  }
  if (appVersion === 'v3') {
    if (row.displayName !== null && row.displayName !== undefined) return String(row.displayName);
    if (hasOld) return String(row.display_name ?? '');
    throw new Error('v3 has neither a new value nor fallback old column');
  }
  if (!hasNew) throw new Error('v4 needs displayName');
  return String(row.displayName ?? '');
}

function writeProfile(row, appVersion, name) {
  const next = { ...row };
  const hasOld = Object.prototype.hasOwnProperty.call(next, 'display_name');
  const hasNew = Object.prototype.hasOwnProperty.call(next, 'displayName');

  if (appVersion === 'v1') {
    if (!hasOld) throw new Error('v1 cannot write display_name');
    next.display_name = name;
    return next;
  }

  if (!hasNew) throw new Error(appVersion + ' cannot write displayName');
  next.displayName = name;
  if ((appVersion === 'v2' || appVersion === 'v3') && hasOld) {
    next.display_name = name;
  }
  return next;
}

function backfillBatch(rows, cursor, limit) {
  const sorted = rows.slice().sort((a, b) => a.id - b.id);
  const start = cursor === null ? 0 : sorted.findIndex((row) => row.id > cursor);
  const from = start < 0 ? sorted.length : start;
  const take = Math.max(0, Math.floor(limit));
  const window = sorted.slice(from, from + take);

  const updates = [];
  for (const row of window) {
    if (row.display_name === null || row.display_name === undefined) continue;
    if (row.displayName !== row.display_name) {
      updates.push({ id: row.id, displayName: row.display_name });
    }
  }
  const last = window[window.length - 1];
  return {
    updates,
    nextCursor: last ? last.id : cursor,
    done: from + window.length >= sorted.length,
  };
}
`,checks:[{id:"reads",label:"readProfile() reads the right column for v1–v4 with fallback"},{id:"writes",label:"writeProfile() dual-writes when needed and respects dropped columns"},{id:"backfill",label:"backfillBatch() resumes by cursor and copies missing or stale values"},{id:"plan",label:"All six deploy steps serve mixed traffic with zero errors or mismatches"}],passSummary:"Your version-tolerant code rides through expand, dual-write, batched backfill, read cutover, stopped old writes and final contract with zero failed requests or mismatched reads.",failSummary:"Some checks failed. v2 reads old and dual-writes; v3 prefers new with an old fallback and still dual-writes; v4 uses new only. Backfill must compare the columns, copy stale values too, and advance its cursor."}};function U(o,a,t){return Math.max(a,Math.min(t,o))}function He(o){let a=o>>>0;return()=>{a=a+1831565813>>>0;let t=Math.imul(a^a>>>15,1|a);return t^=t+Math.imul(t^t>>>7,61|t),((t^t>>>14)>>>0)/4294967296}}const Be=56,Ue=5,je=60,Ye=92,ze=2.75,de=190,Je=20;function We(o){const a=U(o,Ue,je),t=1e3/a,n=Math.max(0,de*(1/a-1/60)),s=de/a,p=U(100-n/Je*100,0,100),h=a*Be/1024,l=p>=Ye,r=h<=ze;return{rate:a,updateMs:t,extraJump:n,totalJump:s,smoothness:p,bandwidth:h,smoothOk:l,bandwidthOk:r,pass:l&&r}}const ce=50,Ve=40,Ge=.04,Ke=1e3/60,Xe=110,Ze=93,pe=0,ue=200,Qe=1e4,ee=400,et=12,tt=[11,23,37,41,59];function he(o){const t=o/1e3;return{x:400+268*Math.sin(1.02*t+.2),y:198+58*Math.sin(2*1.02*t+.55)}}function st(o,a){return Math.hypot(o.x-a.x,o.y-a.y)}function at(o,a){const t=He(o),n=[];for(let s=0;s<=a+ce*4;s+=ce){const p=t()*Ve,h=t()<Ge;n.push({t:s,jitter:p,arrive:s+p,dropped:h})}return n}function nt(o,a,t=Qe){const n=U(o,pe,ue),s=at(a,t),p=[];let h=0,l=null,r=[],c=0,e=0;for(let u=0;u<=t;u+=Ke){for(;h<s.length&&s[h].arrive<=u;){const b=s[h];h+=1,b.dropped||p.push({t:b.t,arrive:b.arrive,dropped:!1,pos:he(b.t)})}const f=u-n,y=he(Math.max(0,f));let m,g=null,x=null;for(const b of p)if(b.t<=f)g=b;else{x=b;break}if(p.length===0)m=l?{...l}:{...y},u>=ee&&(e+=1);else if(x){const b=g??p[0],S=x.t-b.t,T=S>0?U((f-b.t)/S,0,1):1;m={x:b.pos.x+(x.pos.x-b.pos.x)*T,y:b.pos.y+(x.pos.y-b.pos.y)*T}}else f>p[p.length-1].t?(u>=ee&&(e+=1),m=l?{...l}:{...(g??p[p.length-1]).pos}):m={...(g??p[0]).pos};if(u>=ee&&l!==null){const b=st(m,y);r.push(b),b>c&&(c=b)}l=m}const i=r.length?r.reduce((u,f)=>u+f,0)/r.length:0,d=U(100*(1-i/et),0,100);return{seed:a,smoothness:d,meanError:i,maxError:c,underruns:e}}const fe=new Map;function rt(o){const a=U(Math.round(o/5)*5,pe,ue),t=fe.get(a);if(t)return t;const n=tt.map(i=>nt(a,i)),s=n.reduce((i,d)=>i+d.smoothness,0)/n.length,p=Math.min(...n.map(i=>i.smoothness)),h=n.reduce((i,d)=>i+d.underruns,0),l=h/n.length,r=s>=Ze,c=a<=Xe,e={delay:a,runs:n,avgSmoothness:s,worstSmoothness:p,totalUnderruns:h,avgUnderruns:l,smoothOk:r,delayOk:c,pass:r&&c};return fe.set(a,e),e}const ye=90,ot=220,it=300,W=160,me=640,lt=18,ge=0,we=400,be=10,dt=6,ct=11,pt=[300,800,1300,1800,2300,2800,3300,3800,4300,4800,5300,5800],ut=[550,1450,2350,3250,4150,5050],ve=(me-W)/it*1e3;function xe(o){if(o<=0)return W;const a=ve*2,t=o%a/ve,n=t<=1?t:2-t;return W+(me-W)*n}function ke(o,a,t){const n=U(t,ge,we),s=a+ye,p=o==="stale"?ot:0,h=a-ye-p,l=s-n,r=xe(h),c=xe(l),e=Math.abs(c-r);return{kind:o,fireMs:a,arrivalMs:s,aimX:r,checkX:c,errorPx:e,hit:e<=lt+1e-9,checkTimeMs:l}}const Se=new Map;function ht(o){const a=U(Math.round(o/be)*be,ge,we),t=Se.get(a);if(t)return t;const n=pt.map(i=>ke("fair",i,a)),s=ut.map(i=>ke("stale",i,a)),p=n.filter(i=>i.hit).length,h=s.filter(i=>i.hit).length,l=p>=ct,r=dt-h,c=h===0,e={windowMs:a,fairShots:n,staleShots:s,fairHits:p,staleHits:h,fairPass:l,staleBlocked:r,stalePass:c,pass:l&&c};return Se.set(a,e),e}const ft=60,yt={clientFpsMs:25,serverHitchMs:100,jitterMs:80,tcpStallMs:100};function j(o){return Math.round(o*1e3)/1e3}function mt(o){const a=Math.max(0,1e3/o.clientFps-1e3/ft),t=1e3/o.serverHz,n=1e3/o.snapshotHz,s=o.inputBufferMs,p=o.jitterMs*2,h=o.serverHitchMs,l=o.transport==="tcp"&&o.lossPct>0?o.tcpStallMs:0,r=a+t+n+s+p+h+l;return{frameMs:j(a),tickMs:j(t),snapshotMs:j(n),bufferMs:j(s),jitterMs:j(p),hitchMs:j(h),tcpMs:j(l),totalMs:j(r)}}const te=[{id:"ticket-1042",short:"Everything stutters",player:"Mika",complaint:"Everything stutters, even the menus. Ping looks fine, 42 ms.",truth:"client-fps",sample:{transport:"udp",rttMs:42,clientFps:18,serverHz:30,snapshotHz:20,inputBufferMs:0,jitterMs:4,lossPct:0,serverHitchMs:0,tcpStallMs:0}},{id:"ticket-1047",short:"Everyone froze together",player:"Dax",complaint:"All eight players froze at the same moment for a beat, then carried on.",truth:"server-hitch",sample:{transport:"udp",rttMs:55,clientFps:60,serverHz:30,snapshotHz:20,inputBufferMs:0,jitterMs:6,lossPct:0,serverHitchMs:180,tcpStallMs:0}},{id:"ticket-1051",short:"One dropped packet freezes it",player:"Rin",complaint:"One dropped packet freezes the whole match for a quarter second. My ping is 48 ms.",truth:"tcp-hol",sample:{transport:"tcp",rttMs:48,clientFps:60,serverHz:30,snapshotHz:20,inputBufferMs:0,jitterMs:5,lossPct:1.5,serverHitchMs:0,tcpStallMs:190}},{id:"ticket-1063",short:"Rubber-banding on Wi-Fi",player:"Nia",complaint:"Ping averages 68 ms, but movement rubber-bands in bursts on hotel Wi-Fi.",truth:"jitter",sample:{transport:"udp",rttMs:68,clientFps:60,serverHz:30,snapshotHz:20,inputBufferMs:12,jitterMs:55,lossPct:.5,serverHitchMs:0,tcpStallMs:0}}],gt=200,se=7,wt=4,Ae=18,bt=320,V=[55,70,60,80,65,58,72,62,76,54,68,64,74,78,66,60,70,62],G=[110,130,120,260,115,125,310,140,120,280,105,135,125,250,118,128,300,112];function Ee(o){let a=o+1831565813>>>0;return a=Math.imul(a^a>>>15,a|1),a^=a+Math.imul(a^a>>>7,a|61),((a^a>>>14)>>>0)/4294967296}function Ne(){return{turn:0,seed:1337,supplyX:3,luck:0,units:[{id:0,owner:0,x:1,y:1},{id:1,owner:0,x:1,y:2},{id:2,owner:1,x:5,y:1},{id:3,owner:1,x:5,y:2}]}}function $e(o,a,t){return Math.max(a,Math.min(t,o))}function vt(o){const a=o%6,t=a<3?1:-1;return[{player:0,unitId:0,dx:t,dy:0},{player:0,unitId:1,dx:0,dy:a%2===0?1:-1},{player:1,unitId:2,dx:-t,dy:0},{player:1,unitId:3,dx:0,dy:a%2===0?-1:1}]}function Te(o,a,t){const n=o.units.map(h=>({...h}));for(const h of a){const l=n.find(r=>r.id===h.unitId);!l||l.owner!==h.player||(l.x=$e(l.x+h.dx,0,se-1),l.y=$e(l.y+h.dy,0,wt-1))}const s=t??Ee(o.seed),p=(Math.floor(s*4294967295)^(o.seed<<5|o.seed>>>3))>>>0;return{turn:o.turn+1,seed:p,supplyX:Math.min(se-1,Math.floor(s*se)),luck:Math.round(s*1e3),units:n}}function K(o){const a=o.units.map(t=>`${t.id}:${t.x},${t.y}`).join("|");return`${o.turn};${o.seed};${o.supplyX};${o.luck};${a}`}function xt(o,a,t=!1,n=Ae){const p=(Number.isFinite(o)?Math.max(0,o):0)*gt;let h=Ne(),l=Ne();const r=[];let c=0,e=0;for(let i=0;i<n;i+=1){const d=V[i%V.length],u=G[i%G.length],f=d>p,y=u>p,m=vt(i);{if(f||y){c+=1,r.push({turn:i,status:"stall",worldA:{...h,units:h.units.map(T=>({...T}))},worldB:{...l,units:l.units.map(T=>({...T}))},checksumA:K(h),checksumB:K(l),latencyA:d,latencyB:u,lateA:f,lateB:y});continue}const S=Ee(h.seed);h=Te(h,m,S),l=Te(l,m,t?(S+.37)%1:S)}const g=K(h),x=K(l),b=g!==x;b&&(e+=1),r.push({turn:i,status:b?"desync":f||y?"late":"ok",worldA:{...h,units:h.units.map(S=>({...S}))},worldB:{...l,units:l.units.map(S=>({...S}))},checksumA:g,checksumB:x,latencyA:d,latencyB:u,lateA:f,lateB:y})}return{turns:r,stalls:c,desyncTurns:e,maxLatency:Math.max(...V,...G),finalA:h,finalB:l}}const Re=24,Oe=[6,7,15],ae=3;function kt(o=Re){const a=[];for(let t=1;t<=o;t+=1){const n=(t-1)%6,s=n<3?1:0,p=n===1||n===2?1:0;a.push({seq:t,dx:s,dy:p})}return a}function ne(){return{acked:0,dx:0,dy:0,seen:{}}}function St(o){return o.reduce((a,t)=>({dx:a.dx+t.dx,dy:a.dy+t.dy}),{dx:0,dy:0})}function At(o,a,t,n=Oe,s=Re){const p=kt(s),h=St(p),l=new Set(n),r=ne(),c=[],e=[];for(let f=1;f<=s;f+=1){const y=o(p.slice(0,f),t),m={seq:y?.seq??0,inputs:Array.isArray(y?.inputs)?y.inputs.map(g=>({...g})):[]};c.push(m),!l.has(f)&&(e.push(f),a(r,{seq:m.seq,inputs:m.inputs.map(g=>({...g}))}))}const i=n.filter(f=>r.acked>=f).length,d=n.length-i,u=r.acked===s&&r.dx===h.dx&&r.dy===h.dy;return{sentPackets:c,deliveredPackets:e,state:r,expected:h,recovered:i,missing:d,lostSeqs:[...n],ok:u,redundancy:t}}const Et=4,Nt=["gs-1","gs-2","gs-3"];function $t(){return{state:"Ready",players:[]}}function Tt(){return Object.fromEntries(Nt.map(o=>[o,$t()]))}function H(o){return{state:o.state,players:[...o.players]}}function Rt(o,a){const t=H(o);if(t.state==="Unhealthy"||t.state==="Shutdown")return t;switch(a.type){case"READY":return t.state==="Allocated"?{state:"Ready",players:[]}:t;case"ALLOCATE":return(t.state==="Ready"||t.state==="Reserved")&&(t.state="Allocated"),t;case"RESERVE":return t.state==="Ready"&&(t.state="Reserved"),t;case"PLAYER_CONNECT":return t.state!=="Allocated"||!a.playerId||t.players.includes(a.playerId)||t.players.length>=Et||t.players.push(a.playerId),t;case"PLAYER_DISCONNECT":return t.state!=="Allocated"||!a.playerId||(t.players=t.players.filter(s=>s!==a.playerId)),t;case"UNHEALTHY":case"CRASH":return{state:"Unhealthy",players:[]};case"EXIT":case"SHUTDOWN":return{state:"Shutdown",players:[]};default:return t}}const Ot=[{id:"s1",serverId:"gs-1",command:{type:"ALLOCATE"},label:"ALLOCATE",why:"A Ready server is claimed by the allocator: Ready → Allocated."},{id:"s2",serverId:"gs-1",command:{type:"PLAYER_CONNECT",playerId:"p1"},label:"PLAYER_CONNECT p1",why:"Player p1 joins the Allocated match; the SDK list records the seat."},{id:"s3",serverId:"gs-1",command:{type:"PLAYER_CONNECT",playerId:"p1"},label:"PLAYER_CONNECT p1",why:"Duplicate connect for p1 is ignored — the player list does not double-count."},{id:"s4",serverId:"gs-2",command:{type:"RESERVE",seconds:60},label:"RESERVE 60",why:"A Ready server can be Reserved: protected from autoscaler scale-down, not yet Allocated."},{id:"s5",serverId:"gs-2",command:{type:"ALLOCATE"},label:"ALLOCATE",why:"A Reserved server can still be allocated when matchmaking confirms it."},{id:"s6",serverId:"gs-1",command:{type:"PLAYER_CONNECT",playerId:"p2"},label:"PLAYER_CONNECT p2",why:"A second player joins gs-1; both players are tracked while Allocated."},{id:"s7",serverId:"gs-1",command:{type:"UNHEALTHY"},label:"UNHEALTHY",why:"Missed health pings move the GameServer to Unhealthy and clear its active players."},{id:"s8",serverId:"gs-1",command:{type:"ALLOCATE"},label:"ALLOCATE",why:"Unhealthy is terminal: a late ALLOCATE must not resurrect or corrupt the server state."},{id:"s9",serverId:"gs-2",command:{type:"PLAYER_DISCONNECT",playerId:"p1"},label:"PLAYER_DISCONNECT p1",why:"p1 is not on gs-2, so disconnecting them changes nothing."},{id:"s10",serverId:"gs-3",command:{type:"EXIT"},label:"EXIT",why:"A clean process exit tells Agones the match is over: Shutdown."},{id:"s11",serverId:"gs-1",command:{type:"READY"},label:"READY",why:"READY cannot heal an Unhealthy server; the controller will replace its Pod."},{id:"s12",serverId:"gs-2",command:{type:"PLAYER_CONNECT",playerId:"p2"},label:"PLAYER_CONNECT p2",why:"Another player joins the Allocated gs-2 match."},{id:"s13",serverId:"gs-2",command:{type:"PLAYER_CONNECT",playerId:"p3"},label:"PLAYER_CONNECT p3",why:"The player list grows while gs-2 remains Allocated."},{id:"s14",serverId:"gs-2",command:{type:"READY"},label:"READY",why:"Calling READY on an Allocated server reuses it: back to Ready and the player list resets."},{id:"s15",serverId:"gs-2",command:{type:"ALLOCATE"},label:"ALLOCATE",why:"The reused Ready server is immediately allocatable for a fresh match."},{id:"s16",serverId:"gs-3",command:{type:"ALLOCATE"},label:"ALLOCATE",why:"Shutdown is terminal; an Allocate request cannot reuse a shut-down GameServer."}];function re(o){return Object.fromEntries(Object.entries(o).map(([a,t])=>[a,H(t)]))}function It(o){if(!o||typeof o!="object")return!1;const a=o;return typeof a.state=="string"&&["Ready","Allocated","Reserved","Unhealthy","Shutdown"].includes(a.state)&&Array.isArray(a.players)&&a.players.every(t=>typeof t=="string")}function Ie(o){const a=Tt(),t=re(a),n=[re(t)],s=[];let p=0,h=0;for(const l of Ot){const r=H(t[l.serverId]);let c,e;try{const d=o(H(r),{...l.command,...l.command.playerId?{playerId:l.command.playerId}:{}});It(d)?c=H(d):(e="reduceGameServer() must return { state, players[] }.",p+=1,c=H(r))}catch(d){e=d instanceof Error?d.message:String(d),p+=1,c=H(r)}const i=r.state!==c.state||JSON.stringify(r.players)!==JSON.stringify(c.players);i||(h+=1),t[l.serverId]=H(c),s.push({stepId:l.id,serverId:l.serverId,command:l.command,before:r,after:H(c),changed:i,error:e}),n.push(re(t))}return{initial:a,rows:s,snapshots:n,errors:p,ignored:h}}const X=8,Mt=2,oe=9,Me={kind:"absolute",size:2},Ct=12,_t=4,Pt=2,Ce=["eu","us","ap"],_e=[2,3,1,4,2,0,0,1,0,0,0,0];function ie(o){return o.map(a=>({...a}))}function Lt(o,a){return a.region===void 0||o.region===a.region}function Dt(o,a){const t=ie(o),n=a.selectors.length>0?a.selectors:[{}];for(const s of n){const p=t.filter(h=>h.state==="Ready"&&h.capacity>=a.partySize&&Lt(h,s)).sort((h,l)=>h.id.localeCompare(l.id));if(p.length>0){const h=p[0];return t.map(l=>l.id===h.id?{...l,state:"Allocated",matchId:a.matchId}:l)}}return t}function qt(o,a,t=0,n=1/0){const s=Math.max(0,o);let p=0;a.kind==="absolute"?p=Math.max(0,a.size):p=Math.ceil(s*Math.max(0,a.percentage)/100);const h=s+p,l=Number.isFinite(n)?Math.max(t,n):h;return Math.min(Math.max(h,t),l)}function Ft(o,a){return Math.max(0,a.size)}function Ht(){return[{id:"s-01",region:"eu",state:"Ready",capacity:X,matchId:null},{id:"s-02",region:"us",state:"Ready",capacity:X,matchId:null}]}function Bt(o){const a=o%2===0?[{region:"eu"},{region:"us"},{region:"ap"}]:[{region:"us"},{region:"eu"},{region:"ap"}],t=[4,6,2,5,3,6,4];return{matchId:`m-${String(o+1).padStart(2,"0")}`,partySize:t[o%t.length],selectors:a}}function Ut(o,a){if(!Array.isArray(o)||o.length!==a)return null;const t=["Ready","Allocated","Reserved","Unhealthy"],n=[];for(const s of o){if(!s||typeof s!="object")return null;const p=s;if(typeof p.id!="string"||typeof p.region!="string"||typeof p.capacity!="number"||!t.includes(p.state)||!(p.matchId===null||typeof p.matchId=="string"))return null;n.push({id:p.id,region:p.region,state:p.state,capacity:p.capacity,matchId:p.matchId??null})}return n}function jt(o,a){let t=Ht(),n=3,s=0,p=!1;const h=_e.reduce((f,y)=>f+y,0),l=[],r=[],c=[];let e=0,i=0,d=0;for(let f=1;f<=Ct;f+=1){const y=[],m=[],g=[];t=t.map(v=>({...v}));for(let v=l.length-1;v>=0;v-=1)if(l[v].releaseRound<=f){const k=l.splice(v,1)[0];m.push(k.matchId),t=t.map($=>$.id===k.serverId?{...$,state:"Ready",matchId:null}:$)}if(m.length>0&&y.push(`${m.length} match${m.length===1?"":"es"} finished → server${m.length===1?"":"s"} back to Ready`),f===_t&&!p){p=!0;const v=`s-${String(n).padStart(2,"0")}`;n+=1,t.push({id:v,region:"eu",state:"Reserved",capacity:X,matchId:null}),y.push(`${v} enters Reserved — protected from scaling, not allocatable`)}const x=[];for(let v=0;v<_e[f-1];v+=1){const k=Bt(s);s+=1,r.push(k),x.push(k)}const b=[];for(const v of r){const k=t;let $=null;try{$=Ut(o(ie(k),{...v,selectors:v.selectors.map(q=>({...q}))}),k.length)}catch{$=null}if(!$){b.push(v);continue}const B=new Set;let O=!1;for(let q=0;q<k.length;q+=1){const Q=k[q],Y=$[q];if(Q.id!==Y.id){O=!0;break}Y.state==="Allocated"&&Y.matchId!==null&&Q.state==="Allocated"&&Q.matchId!==null&&Q.matchId!==Y.matchId&&(e+=1,O=!0),Y.state==="Allocated"&&Y.matchId===v.matchId&&(B.has(Y.id)&&(O=!0),B.add(Y.id))}const D=$.filter(q=>q.state==="Allocated"&&q.matchId===v.matchId);if(D.length>1&&(e+=1,O=!0),O){b.push(v);continue}if(D.length===1){const q=D[0];t=$,g.push(v.matchId),i+=1,l.push({matchId:v.matchId,serverId:q.id,releaseRound:f+Pt})}else b.push(v)}r.length=0,r.push(...b);const S=t.filter(v=>v.state==="Allocated").length;let T;try{T=Number(a(S,{...Me},Mt,oe))}catch{T=Number.NaN}const _=Number.isFinite(T)?Math.max(0,Math.min(oe,Math.round(T))):0,J=t.filter(v=>v.state==="Reserved").length,P=Math.max(_,S+J);if(t.length<P){const v=Math.min(P-t.length,oe-t.length);for(let k=0;k<v;k+=1){const $=`s-${String(n).padStart(2,"0")}`;n+=1,t.push({id:$,region:Ce[(n+k)%Ce.length],state:"Ready",capacity:X,matchId:null})}v>0&&y.push(`scaled up +${v} Ready (target ${_})`)}else if(t.length>P){let v=t.length-P;const k=[];for(let $=t.length-1;$>=0;$-=1){const B=t[$];if(v>0&&B.state==="Ready"){v-=1;continue}k.unshift(B)}v<t.length-P&&y.push(`scaled down ${t.length-k.length} idle Ready (target ${_})`),t=k}S>0&&Ft(S,Me)===0&&y.push("no buffer configured"),t.filter(v=>v.state==="Allocated").length===0&&_===0&&y.push("scaled to zero");const N={Ready:0,Allocated:0,Reserved:0,Unhealthy:0};for(const v of t)N[v.state]+=1;d=Math.max(d,r.length),c.push({round:f,roundLabel:`Round ${f}`,completed:m,served:g,queued:r.map(v=>v.matchId),arriving:x.map(v=>v.matchId),requested:x.length,desired:_,events:y,servers:ie(t),counts:N,totalAllocated:N.Allocated})}const u=i;return{rounds:c,placed:u,unplaced:h-u,doubleBooked:e,maxQueue:d,allPlaced:u===h&&r.length===0,totalMatches:h}}const Yt=8,zt=3,Jt=["Ava","Ben","Cleo","Dax","Eli","Fay","Gus","Hana"],Pe=[{id:"expand",title:"1 · Expand schema",schema:"both",traffic:["v1","v1","v1","v1","v1","v1"],backfill:!1,summary:"Add nullable displayName. Old v1 code keeps reading and writing display_name."},{id:"dual-write",title:"2 · Deploy dual-write v2",schema:"both",traffic:["v2","v1","v2","v1","v2","v2"],backfill:!1,summary:"Rolling deploy mixes v1 and v2. v2 still reads old but writes both columns; v1 writes old only."},{id:"backfill",title:"3 · Backfill in batches",schema:"both",traffic:["v2","v2","v2","v2","v2","v2"],backfill:!0,summary:"All writers are dual-write. Copy old → new with a resumable cursor until every row matches."},{id:"read-cutover",title:"4 · Switch reads to new",schema:"both",traffic:["v3","v2","v3","v2","v3","v2"],backfill:!1,summary:"Deploy v3: reads prefer displayName (falling back to old) and still dual-writes both."},{id:"stop-old-writes",title:"5 · Stop old writes",schema:"both",traffic:["v4","v3","v4","v3","v4","v4"],backfill:!1,summary:"Deploy v4: reads and writes displayName only. Old column remains in place as a rollback safety net."},{id:"contract",title:"6 · Contract: drop old",schema:"new",traffic:["v4","v4","v4","v4","v4","v4"],backfill:!1,summary:"Remove display_name. Every live instance is v4 and never touches it."}],Wt=[{id:"expand",title:"1 · Expand schema",schema:"both",traffic:["v1","v1","v1","v1","v1","v1"],backfill:!1,summary:"The new column exists, but nothing has dual-written or backfilled it."},{id:"contract-early",title:"2 · Drop old immediately",schema:"new",traffic:["v1","v1","v1","v1","v1","v1"],backfill:!1,summary:"v1 is still live and reads/writes display_name. The column is gone."},{id:"new-only",title:"3 · Deploy v4 on half-empty data",schema:"new",traffic:["v4","v4","v4","v4","v4","v4"],backfill:!1,summary:"v4 reads displayName, but rows never backfilled are still null."}];function Vt(){return Jt.map((o,a)=>({id:a+1,display_name:o}))}function Gt(o){return o==="old"?["id","display_name"]:o==="new"?["id","displayName"]:["id","display_name","displayName"]}function Kt(o,a,t){return o.map(n=>{const s={id:n.id};return(t==="old"||t==="both"&&a!=="new")&&(s.display_name=n.display_name??null),t==="both"&&(a==="old"?s.displayName=null:s.displayName=n.displayName??null),t==="new"&&(s.displayName=n.displayName??null),s})}function Xt(o,a){const t=[],n=a.traffic;for(let s=0;s<n.length;s+=1){const p=(o*2+s%3)%Yt+1,h=n[s];t.push({kind:"write",version:h,id:p,name:`s${o+1}-${s}`}),t.push({kind:"read",version:n[s],id:p}),t.push({kind:"read",version:n[(s+1)%n.length],id:p})}return t}function Le(o,a,t,n){let s="old",p=Vt();const h=new Map(p.map(d=>[d.id,String(d.display_name??"")])),l=[],r=[];for(let d=0;d<o.length;d+=1){const u=o[d];u.schema!==s&&(p=Kt(p,s,u.schema),s=u.schema);const f=new Set(Gt(s));let y=0,m=0,g=0,x=0,b=null;const S=N=>{b===null&&(b=N)},T=Xt(d,u);for(const N of T){const v=p.find(k=>k.id===N.id);if(v)if(N.kind==="write"){x+=1;try{const k=t({...v},N.version,N.name),$=Object.keys(k??{}),B=$.filter(D=>!f.has(D)),O=[...f].filter(D=>!$.includes(D));if(!k||k.id!==v.id||B.length>0||O.length>0){y+=1,S(`Step ${d+1}: ${N.version} write returned columns [${$.join(", ")}], but the schema has [${[...f].join(", ")}]`);continue}p=p.map(D=>D.id===v.id?{...k}:D),h.set(v.id,N.name)}catch(k){y+=1,S(`Step ${d+1}: ${N.version} write on profile ${N.id} threw: ${k instanceof Error?k.message:String(k)}`)}}else{g+=1;const k=h.get(N.id)??"";try{const $=a({...v},N.version);$!==k&&(m+=1,S(`Step ${d+1}: ${N.version} read profile ${N.id} as ${JSON.stringify($)}, expected ${JSON.stringify(k)}`))}catch($){y+=1,S(`Step ${d+1}: ${N.version} read on profile ${N.id} threw: ${$ instanceof Error?$.message:String($)}`)}}}let _=0,J=0;if(u.backfill){let N=null,v=0;for(;v<40;){v+=1;try{const k=n(p.map(O=>({...O})),N,zt);if(!k||!Array.isArray(k.updates)||k.nextCursor!==null&&typeof k.nextCursor!="number"||typeof k.done!="boolean"){y+=1,S(`Step ${d+1}: backfillBatch returned an invalid batch shape`);break}_+=1;const $=new Map(k.updates.map(O=>[O.id,O]));p=p.map(O=>{const D=$.get(O.id);return D?(J+=1,{...O,displayName:D.displayName}):O});const B=k.nextCursor!==N;if(N=k.nextCursor,k.done)break;if(!B){y+=1,S(`Step ${d+1}: backfill cursor did not advance (stuck at ${String(N)})`);break}}catch(k){y+=1,S(`Step ${d+1}: backfillBatch threw: ${k instanceof Error?k.message:String(k)}`);break}}}const P=p.filter(N=>N.displayName!==null&&N.displayName!==void 0).length;l.push({stepId:u.id,title:u.title,schema:u.schema,errors:y,mismatches:m,reads:g,writes:x,backfillBatches:_,backfillUpdated:J,rowsWithNew:P,rowsTotal:p.length,passed:y===0&&m===0,issue:b}),r.push(p.map(N=>({...N})))}const c=l.reduce((d,u)=>d+u.errors,0),e=l.reduce((d,u)=>d+u.mismatches,0),i=p.every(d=>typeof d.displayName=="string"&&d.displayName.length>0);return{steps:l,totalErrors:c,totalMismatches:e,passed:c===0&&e===0&&i,finalRows:p,finalComplete:i,rowSnapshots:r}}const Zt=1e-4;function w(o){return o instanceof Error?o.message:String(o)}function A(o){return Number.isFinite(o)?Number.isInteger(o)?String(o):o.toFixed(2):String(o)}function M(o){if(o&&typeof o=="object"){const a=o;if(typeof a.x=="number"&&typeof a.y=="number")return`{ x: ${A(a.x)}, y: ${A(a.y)} }`}return JSON.stringify(o)??String(o)}function R(o,a){if(!o||typeof o!="object"||typeof o.x!="number"||typeof o.y!="number"||!Number.isFinite(o.x)||!Number.isFinite(o.y))throw new Error(`${a}() must return { x, y } with finite numbers — got ${M(o)}`);return o}function E(o,a,t=Zt){return Math.abs(o-a)<=t}function le(o,a){let t;try{t=new Function(`"use strict";
${o}
;return typeof ${a} === "function" ? ${a} : undefined;`)}catch(s){throw new Error(`SyntaxError: ${w(s)}`)}let n;try{n=t()}catch(s){throw new Error(`Could not evaluate the file: ${w(s)}`)}if(typeof n!="function")throw new Error(`Expected a function named ${a}(). Check the name and spelling.`);return n}function L(o,a,t,n){const s=o.checks.map(h=>{const l=a[h.id];return{id:h.id,label:h.label,passed:!!l?.passed,detail:l?.detail??t??"Not run."}}),p={ok:s.every(h=>h.passed),fatal:t,checks:s};return n&&(p.outputs=n),p}function F(o,a){let t;try{t=new Function(`"use strict";
${o}
;return { ${a.map(n=>`${n}: (typeof ${n} === "undefined" ? undefined : ${n})`).join(", ")} };`)}catch(n){throw new Error(`SyntaxError: ${w(n)}`)}try{return t()}catch(n){throw new Error(`Could not evaluate the file: ${w(n)}`)}}function Qt(o,a,t){return Math.max(a,Math.min(t,o))}function C(o,a){return{ok:!1,fatal:a,checks:o.checks.map(t=>({id:t.id,label:t.label,passed:!1,detail:a}))}}function es(o){const a=I["predict-input"];let t;try{t=le(o,a.functionName)}catch(s){return C(a,w(s))}const n={};try{const s=R(t({x:10,y:20},{x:1,y:0},4),a.functionName),p=R(t({x:10,y:20},{x:-1,y:0},4),a.functionName),h=R(t({x:10,y:20},{x:0,y:-1},4),a.functionName);E(s.x,14)&&E(s.y,20)&&E(p.x,6)&&E(p.y,20)&&E(h.x,10)&&E(h.y,16)?n.moves={passed:!0,detail:"Input (1, 0) at speed 4 moved (10, 20) → (14, 20) with no wait for the server."}:n.moves={passed:!1,detail:`Expected (10, 20) + right at speed 4 → { x: 14, y: 20 }, left → { x: 6, y: 20 }, up → { x: 10, y: 16 }. Got right → ${M(s)}, left → ${M(p)}, up → ${M(h)}.`}}catch(s){n.moves={passed:!1,detail:`Threw: ${w(s)}`}}try{const s=R(t({x:0,y:0},{x:1,y:1},4),a.functionName),p=Math.hypot(s.x,s.y),h=E(s.x,s.y,.001);E(p,4,.001)&&h&&s.x>0&&s.y>0?n.diagonal={passed:!0,detail:`Input (1, 1) moved ${A(p)} px in total (x ≈ ${A(s.x)}, y ≈ ${A(s.y)}) — same speed as a straight move.`}:n.diagonal={passed:!1,detail:`Expected a 4 px move split across both axes (x ≈ 2.83, y ≈ 2.83). Got ${M(s)} — a total move of ${A(p)} px. ${p>4.05?"That is diagonal speed-walking: normalize the input vector.":"Move along both axes with equal components."}`}}catch(s){n.diagonal={passed:!1,detail:`Threw: ${w(s)}`}}try{const h=R(t({x:10,y:20},{x:0,y:0},4),a.functionName),l=E(h.x,10)&&E(h.y,20),r={x:5,y:6},c={x:1,y:0},e=R(t(r,c,4),a.functionName),i=r.x===5&&r.y===6,d=c.x===1&&c.y===0,u=e!==r;if(l&&i&&d&&u)n.pure={passed:!0,detail:"Zero input left the position at (10, 20); predicted/input objects were untouched; a new object was returned."};else{const f=[];l||f.push(`zero input returned ${M(h)} instead of (10, 20)`),i||f.push("the predicted object was mutated"),d||f.push("the input object was mutated"),u||f.push("the function returned the same predicted object instead of a new one"),n.pure={passed:!1,detail:`Keep it pure: ${f.join("; ")}.`}}}catch(s){n.pure={passed:!1,detail:`Threw: ${w(s)}`}}return L(a,n)}function De(o,a,t){const n=Math.hypot(a.x,a.y)||1;return{x:o.x+a.x/n*t,y:o.y+a.y/n*t}}function qe(o,a){const h=[];for(let g=1;g<=24;g+=1){const x=g<=8?1:g<=16?0:1,b=g>8&&g<=16?1:0;h.push({seq:g,x,y:b})}let l={x:0,y:0},r=0,c={x:0,y:0};const e=[],i=[];let d=0,u=0;const f=g=>{const x=e.map(_=>({..._})),b={...c},S=R(o({...g},x,4),"reconcile"),T=Math.hypot(S.x-b.x,S.y-b.y);T>d&&(d=T),u+=1,c={x:S.x,y:S.y}};for(let g=1;g<=24;g+=1){for(const b of i)b.at===g&&(f(b.snapshot),b.at=Number.POSITIVE_INFINITY);const x=h[g-1];c=De(c,x,4),e.push(x),g!==a&&(l=De(l,x,4),r=g),g%3===0&&i.push({at:g+6,snapshot:{x:l.x,y:l.y,ackSeq:r}})}const y=i.filter(g=>Number.isFinite(g.at)).sort((g,x)=>g.at-x.at);for(const g of y)f(g.snapshot);const m=Math.hypot(c.x-l.x,c.y-l.y);return{maxSnap:d,finalDrift:m,snapshotsChecked:u}}function ts(o){const a=I["reconcile-and-replay"];let t;try{t=le(o,a.functionName)}catch(s){return C(a,w(s))}const n={};try{const s=R(t({x:100,y:50,ackSeq:10},[],4),"reconcile");E(s.x,100)&&E(s.y,50)?n.trust={passed:!0,detail:"No pending inputs → returned the snapshot position (100, 50) unchanged."}:n.trust={passed:!1,detail:`Expected { x: 100, y: 50 } when pendingInputs is empty — got ${M(s)}.`}}catch(s){n.trust={passed:!1,detail:`Threw: ${w(s)}`}}try{const s={x:100,y:50,ackSeq:10},p=[{seq:9,x:1,y:0},{seq:10,x:1,y:0},{seq:11,x:1,y:0},{seq:12,x:0,y:1},{seq:13,x:-1,y:0}],h=JSON.stringify(s),l=JSON.stringify(p),r=R(t(s,p,4),"reconcile");if(JSON.stringify(s)!==h||JSON.stringify(p)!==l)n.replay={passed:!1,detail:"Snapshot or pendingInputs was mutated. Filter into a new array or loop over them without changing the originals."};else if(E(r.x,100)&&E(r.y,54))n.replay={passed:!0,detail:"Skipped acked inputs 9 & 10, replayed 11, 12 & 13 in order → { x: 100, y: 54 }."};else{const e=r.x===100&&r.y===50?"It looks like only the snapshot was returned; seq 11–13 were never replayed.":r.y===54&&r.x>100?"It looks like an acknowledged input was replayed too; ackSeq is inclusive, so skip every seq ≤ 10.":"Replay only inputs with seq > ackSeq, oldest first.";n.replay={passed:!1,detail:`Expected { x: 100, y: 54 } — got ${M(r)}. ${e}`}}}catch(s){n.replay={passed:!1,detail:`Threw: ${w(s)}`}}try{const s=qe(t,null),p=s.maxSnap<=.1&&s.finalDrift<=.01&&s.snapshotsChecked>0;n.loop={passed:p,detail:p?`Max snap-back ${A(s.maxSnap)} px across ${s.snapshotsChecked} delayed snapshots (limit 0.10 px); final drift ${A(s.finalDrift)} px. The correction is invisible.`:`Max snap-back ${A(s.maxSnap)} px across ${s.snapshotsChecked} delayed snapshots (limit 0.10 px); final drift ${A(s.finalDrift)} px. With no loss, a correct replay should barely move the player. ${s.maxSnap>10?"Snapshots are wiping out pending inputs.":"Check that acked inputs are not replayed and pending ones are not dropped."}`}}catch(s){n.loop={passed:!1,detail:`Threw: ${w(s)}`}}try{const s=qe(t,7),p=s.maxSnap<=6&&s.finalDrift<=.01&&s.snapshotsChecked>0;n.loss={passed:p,detail:p?`Input #7 was dropped: one correction of ${A(s.maxSnap)} px (limit 6.00 px), then back in sync with ${A(s.finalDrift)} px drift. That is exactly the one-step correction you want.`:`Input #7 was dropped: max snap-back ${A(s.maxSnap)} px (limit 6.00 px), final drift ${A(s.finalDrift)} px. A single lost input should cost one step of correction — not a visible jump every snapshot.`}}catch(s){n.loss={passed:!1,detail:`Threw: ${w(s)}`}}return L(a,n)}function z(o,a){const t=o[a];if(typeof t!="function")throw new Error(`Expected a function named ${a}(). Check the name and spelling.`);return t}function ss(o){const a=I["feel-the-lag-fix"];let t,n;try{t=F(o,["predictPosition","INTERPOLATION_DELAY_MS"]),n=z(t,"predictPosition")}catch(l){return C(a,w(l))}const s={},p=t.INTERPOLATION_DELAY_MS,h={};try{const l={x:10,y:20},r=R(n(l,{x:1,y:0},4),"predictPosition"),c=R(n({x:10,y:20},{x:0,y:-1},4),"predictPosition"),e=R(n({x:0,y:0},{x:.6,y:.8},5),"predictPosition"),i=l.x===10&&l.y===20;if(E(r.x,14)&&E(r.y,20)&&E(c.x,10)&&E(c.y,16)&&E(e.x,3,.001)&&E(e.y,4,.001)&&i)s.predict={passed:!0,detail:"Right, up and diagonal inputs all move immediately by input × speed, and the starting position was not mutated."};else{const u=E(r.x,10)&&E(r.y,20)&&E(c.x,10)&&E(c.y,20),f=i?u?"It still returns the position unchanged. Add input.x * speed to x and input.y * speed to y.":"Move both axes: position.x + input.x * speed, position.y + input.y * speed.":"Return a new { x, y } object instead of changing position.";s.predict={passed:!1,detail:`Expected right (14, 20), up (10, 16), diagonal (3, 4) from the starting values. Got right ${M(r)}, up ${M(c)}, diagonal ${M(e)}. ${f}`}}}catch(l){s.predict={passed:!1,detail:`Threw: ${w(l)}`}}return typeof p!="number"||!Number.isFinite(p)?s.buffer={passed:!1,detail:"INTERPOLATION_DELAY_MS must be a number of milliseconds. Try 100."}:(h.interpolationDelayMs=p,p<60?s.buffer={passed:!1,detail:`${A(p)} ms is too little buffer for 20 ms jitter and snapshots every 50 ms. Remote snapshots will still cause pops. Try 100 ms.`}:p>150?s.buffer={passed:!1,detail:`${A(p)} ms adds more delay than this lab needs. Keep the buffer between 60 and 150 ms.`}:s.buffer={passed:!0,detail:`${A(p)} ms lets the client render between two snapshots while remote motion is only ${A(p)} ms behind.`}),h.predictionOk=!!s.predict.passed,h.bufferOk=!!s.buffer.passed,L(a,s,void 0,h)}function as(o){const a=I["tick-rate-fix"];let t,n;try{t=F(o,["bandwidthKBps","SNAPSHOT_RATE_HZ"]),n=z(t,"bandwidthKBps")}catch(r){return C(a,w(r))}const s={},p=t.SNAPSHOT_RATE_HZ,h=typeof p=="number"&&Number.isFinite(p)&&p>=5&&p<=60,l={};h&&(l.rateHz=p);try{const r=[{rate:20,expected:1.09375},{rate:60,expected:3.28125},{rate:0,expected:0}];let c=null;for(const e of r){const i=n(e.rate);if(typeof i!="number"||!Number.isFinite(i)||!E(i,e.expected,1e-4)){c=`bandwidthKBps(${e.rate}) should be ${e.rate} × 56 ÷ 1024 ≈ ${e.expected.toFixed(2)} KB/s — got ${typeof i=="number"?A(i):JSON.stringify(i)}.`;break}}s.bandwidth=c?{passed:!1,detail:`${c} Multiply rateHz by 56 bytes, then divide by 1024.`}:{passed:!0,detail:"20 Hz → 1.09 KB/s, 60 Hz → 3.28 KB/s, 0 Hz → 0. The conversion is correct."}}catch(r){s.bandwidth={passed:!1,detail:`Threw: ${w(r)}`}}if(h){const r=We(p);s.smoothness=r.smoothOk?{passed:!0,detail:`Smoothness ${r.smoothness.toFixed(1)} at ${A(p)} Hz (target ≥ 92).`}:{passed:!1,detail:`Smoothness ${r.smoothness.toFixed(1)} at ${A(p)} Hz — needs 92. Raise SNAPSHOT_RATE_HZ so updates are smaller.`},s.budget=r.bandwidthOk?{passed:!0,detail:`${r.bandwidth.toFixed(2)} KB/s at ${A(p)} Hz — inside the 2.75 KB/s budget.`}:{passed:!1,detail:`${r.bandwidth.toFixed(2)} KB/s at ${A(p)} Hz — over the 2.75 KB/s budget. Lower SNAPSHOT_RATE_HZ.`}}else{const r=`SNAPSHOT_RATE_HZ must be a number from 5 to 60 — got ${JSON.stringify(p)}.`;s.smoothness={passed:!1,detail:r},s.budget={passed:!1,detail:r}}return L(a,s,void 0,l)}function ns(o){const a=I["interpolation-fix"];let t,n;try{t=F(o,["shouldHoldFrame","INTERPOLATION_DELAY_MS"]),n=z(t,"shouldHoldFrame")}catch(r){return C(a,w(r))}const s={},p=t.INTERPOLATION_DELAY_MS,h=typeof p=="number"&&Number.isFinite(p),l={};try{const r=[{playhead:1200,latest:1100,expected:!0,note:"the playhead (1200) is past the newest snapshot (1100)"},{playhead:950,latest:1100,expected:!1,note:"the playhead (950) is behind the newest snapshot (1100)"},{playhead:1100,latest:1100,expected:!1,note:"the playhead is exactly on the newest snapshot, so that snapshot is available"}];let c=null;for(const e of r){const i=n(e.playhead,e.latest);if(i!==e.expected){c=`shouldHoldFrame(${e.playhead}, ${e.latest}) should return ${e.expected} because ${e.note} — got ${JSON.stringify(i)}.`;break}}s.hold=c?{passed:!1,detail:`${c} Hold only when playheadMs > latestArrivedMs.`}:{passed:!0,detail:"Ahead of the newest snapshot → hold; behind or exactly on it → render. Equality is not a hold."}}catch(r){s.hold={passed:!1,detail:`Threw: ${w(r)}`}}if(h){const r=rt(p);l.delayMs=r.delay,s.smoothness=r.smoothOk?{passed:!0,detail:`Average smoothness ${r.avgSmoothness.toFixed(1)} (worst seed ${r.worstSmoothness.toFixed(1)}) at ${r.delay} ms — target ≥ 93.`}:{passed:!1,detail:`Average smoothness ${r.avgSmoothness.toFixed(1)} (worst ${r.worstSmoothness.toFixed(1)}) at ${r.delay} ms — the playhead outruns late snapshots, so the racer freezes and pops. Raise INTERPOLATION_DELAY_MS.`},s.delay=r.delayOk?{passed:!0,detail:`${r.delay} ms of buffer — inside the 110 ms added-delay budget.`}:{passed:!1,detail:`${r.delay} ms of buffer is over the 110 ms added-delay budget. Smoothness is ${r.avgSmoothness.toFixed(1)}, so lower INTERPOLATION_DELAY_MS while it stays ≥ 93.`}}else{const r="INTERPOLATION_DELAY_MS must be a number of milliseconds. Try 90.";s.smoothness={passed:!1,detail:r},s.delay={passed:!1,detail:r}}return L(a,s,void 0,l)}function rs(o){const a=I["lag-compensation-fix"];let t,n;try{t=F(o,["rewindWindowMs","shouldAcceptStaleShot"]),n=z(t,"rewindWindowMs")}catch(r){return C(a,w(r))}const s={},p={};let h=null;try{const r=[180,100,240];let c=null;for(const e of r){const i=n(e);if(typeof i!="number"||!Number.isFinite(i)){c=`rewindWindowMs(${e}) must return a number — got ${JSON.stringify(i)}.`;break}if(e===180&&(h=i),Math.abs(i-e)>.01){const d=Math.abs(i-e/2)<=.01?"That is only one-way delay. The client view is already one-way old, then the shot flies one-way again.":Math.abs(i-e*2)<=.01?"That is two round trips — twice as much as the round trip itself. It would also let stale shots land.":"The server needs to rewind the client’s view delay (one-way) plus the shot’s flight time (one-way).";c=`rewindWindowMs(${e}) should be ${e} ms — got ${A(i)}. ${d}`;break}}s.rewind=c?{passed:!1,detail:c}:{passed:!0,detail:"100 → 100, 180 → 180, 240 → 240 ms. One-way view delay + one-way flight = the full round trip."}}catch(r){s.rewind={passed:!1,detail:`Threw: ${w(r)}`}}let l=null;if(typeof h=="number"&&Number.isFinite(h)&&(l=Qt(h,0,400),p.windowMs=l),l===null){const r="rewindWindowMs(180) must return a finite number so the server has a rewind window to test.";s.fair={passed:!1,detail:r},s.stale={passed:!1,detail:r}}else{const r=ht(l);s.fair=r.fairPass?{passed:!0,detail:`With a ${r.windowMs} ms window, ${r.fairHits} of 12 fair shots land (target ≥ 11).`}:{passed:!1,detail:`With a ${r.windowMs} ms window, only ${r.fairHits} of 12 fair shots land. A window around the full RTT (180 ms) matches what the shooter saw.`},s.stale=r.stalePass?{passed:!0,detail:`All 6 stale (lag-switched) shots were rejected at ${r.windowMs} ms.`}:{passed:!1,detail:`${r.staleHits} of 6 stale shots landed at ${r.windowMs} ms. The window reaches further back than the round trip — tighten it.`}}try{const r=z(t,"shouldAcceptStaleShot"),c=r(180),e=r(100);c===!1&&e===!1?s.policy={passed:!0,detail:"Stale shots are rejected at 180 ms and 100 ms RTT. Old aim never counts."}:s.policy={passed:!1,detail:`shouldAcceptStaleShot(180) and (100) should both return false — got ${JSON.stringify(c)} and ${JSON.stringify(e)}. Accepting stale aim is the lag-switch exploit.`}}catch(r){s.policy={passed:!1,detail:`Threw: ${w(r)}`}}return L(a,s,void 0,p)}function os(o,a){let h=0,l=0,r=0;const c=[],e=[];let i=0,d=0;const u=y=>{const m={x:r,y:0},g=c.map(S=>({...S})),x=R(a({...y},{...m},g),"onSnapshot"),b=Math.hypot(x.x-m.x,x.y-m.y);b>i&&(i=b),r=x.x,d+=1};for(let y=1;y<=30;y+=1){for(const g of e)g.at===y&&(u(g.snapshot),g.at=Number.POSITIVE_INFINITY);const m={seq:y,dx:1,dy:0};c.push(m),r+=m.dx*o,h+=4,l=y,y%3===0&&e.push({at:y+6,snapshot:{x:h,y:0,ackSeq:l}})}const f=e.filter(y=>Number.isFinite(y.at)).sort((y,m)=>y.at-m.at);for(const y of f)u(y.snapshot);return{maxSnap:i,finalDrift:Math.abs(r-h),snapshotsChecked:d}}function is(o){const a=I["rubber-band-fix"];let t,n;try{t=F(o,["CLIENT_SPEED","onSnapshot"]),n=z(t,"onSnapshot")}catch(r){return C(a,w(r))}const s={},p=t.CLIENT_SPEED,h=typeof p=="number"&&Number.isFinite(p),l=h?p:Number.NaN;h?E(l,4,1e-9)?s.speed={passed:!0,detail:"CLIENT_SPEED = 4 px — the server’s ack advances serverX by 4 px (92 → 104 → 116)."}:s.speed={passed:!1,detail:`CLIENT_SPEED is ${A(l)} px — the server moves 4 px per acknowledged input (serverX 92 → 104 → 116). Set CLIENT_SPEED to 4.`}:s.speed={passed:!1,detail:`CLIENT_SPEED must be a number — got ${JSON.stringify(p)}.`};try{const r=(()=>{const i={x:104,y:0,ackSeq:43},d=[{seq:42,dx:1,dy:0},{seq:43,dx:1,dy:0},{seq:44,dx:1,dy:0},{seq:45,dx:1,dy:0},{seq:46,dx:1,dy:0},{seq:47,dx:1,dy:0}],u=R(n({...i},{x:999,y:999},d.map(f=>({...f}))),"onSnapshot");return{got:u,ok:E(u.x,120)&&E(u.y,0)}})(),c=(()=>{const i={x:50,y:20,ackSeq:7},d=[{seq:7,dx:1,dy:0},{seq:8,dx:0,dy:1},{seq:9,dx:1,dy:0}],u=R(n({...i},{x:0,y:0},d.map(f=>({...f}))),"onSnapshot");return{got:u,ok:E(u.x,54)&&E(u.y,24)}})(),e=(()=>{const i={x:30,y:10,ackSeq:5},d=[{seq:5,dx:1,dy:0}],u=R(n({...i},{x:0,y:0},d.map(f=>({...f}))),"onSnapshot");return{got:u,ok:E(u.x,30)&&E(u.y,10)}})();if(r.ok&&c.ok&&e.ok)s.handler={passed:!0,detail:"Ack 43 snapshot 104 + replay 44–47 (4 inputs × 4 px) = 120. Vertical moves work too, and acked-only inputs leave the snapshot untouched."};else{const i=r.ok?c.ok?`Snapshot (30, 10, ack 5) with only acked input 5 should stay at { x: 30, y: 10 } — got ${M(e.got)}.`:`Snapshot (50, 20, ack 7) with pending 7, 8 (down), 9 (right) should return { x: 54, y: 24 } — got ${M(c.got)}.`:`Snapshot (104, 0, ack 43) with pending 42–47 should return { x: 120, y: 0 } — got ${M(r.got)}. Replay seq 44, 45, 46, 47 only.`;s.handler={passed:!1,detail:`${i} Start from the snapshot and add input.dx * 4 / input.dy * 4 for each input with seq > ackSeq.`}}}catch(r){s.handler={passed:!1,detail:`Threw: ${w(r)}`}}try{if(!h)s.loop={passed:!1,detail:"CLIENT_SPEED must be a finite number before the closed-loop check can run."};else{const r=os(l,n),c=r.maxSnap<=.1&&r.finalDrift<=.01&&r.snapshotsChecked>0;s.loop={passed:c,detail:c?`Max snap-back ${A(r.maxSnap)} px across ${r.snapshotsChecked} delayed snapshots; final drift ${A(r.finalDrift)} px. The sawtooth is gone.`:`Max snap-back ${A(r.maxSnap)} px across ${r.snapshotsChecked} snapshots; final drift ${A(r.finalDrift)} px. If CLIENT_SPEED is ${A(l)} while the server moves 4, or the snapshot overwrites pending moves, corrections stay visible.`}}}catch(r){s.loop={passed:!1,detail:`Threw: ${w(r)}`}}return L(a,s)}function ls(o){const a=I["network-diagnosis"];let t;try{t=F(o,["lagBudget","diagnoseLag"])}catch(l){return C(a,w(l))}const n={},s=t.lagBudget,p=t.diagnoseLag;if(typeof s!="function")n.budget={passed:!1,detail:"Expected a function named lagBudget(sample)."};else try{const l={transport:"tcp",rttMs:50,clientFps:12,serverHz:40,snapshotHz:20,inputBufferMs:10,jitterMs:12,lossPct:0,serverHitchMs:35,tcpStallMs:500},r=[...te.map(e=>e.sample),l];let c=null;for(const e of r){const i=mt(e).totalMs,d=s({...e});if(typeof d!="number"||!Number.isFinite(d)||!E(d,i,.01)){c=`For ${e.transport} client ${e.clientFps} fps / server ${e.serverHz} Hz / snapshots ${e.snapshotHz} Hz / jitter ${e.jitterMs} ms / hitch ${e.serverHitchMs} ms / tcpStall ${e.tcpStallMs} ms / loss ${e.lossPct}%: expected ${A(i)} ms, got ${typeof d=="number"?A(d):String(d)}.`;break}}n.budget=c?{passed:!1,detail:`${c} Add frame cost, tick wait, snapshot interval, input buffer, 2 × jitter, hitch and (only for TCP with loss) the stall.`}:{passed:!0,detail:`All ${r.length} samples match the delay ledger, including a TCP sample with zero loss where the stall must be ignored.`}}catch(l){n.budget={passed:!1,detail:`Threw: ${w(l)}`}}if(typeof p!="function")n.causes={passed:!1,detail:"Expected a function named diagnoseLag(sample)."};else try{const l={transport:"udp",rttMs:40,clientFps:60,serverHz:100,snapshotHz:100,inputBufferMs:0,jitterMs:0,lossPct:0,serverHitchMs:0,tcpStallMs:0},r=[{name:"quiet link",sample:l,expected:"rtt"},{name:"UDP with a nonzero stall counter",sample:{...l,transport:"udp",lossPct:5,tcpStallMs:500},expected:"rtt"},{name:"TCP with zero loss",sample:{...l,transport:"tcp",lossPct:0,tcpStallMs:500},expected:"rtt"},{name:"server hitch exactly at 100 ms",sample:{...l,serverHitchMs:100},expected:"server-hitch"},{name:"TCP HoL exactly at 100 ms with loss",sample:{...l,transport:"tcp",lossPct:1,tcpStallMs:100},expected:"tcp-hol"},{name:"client at 10 fps (frame cost 83.3 ms)",sample:{...l,clientFps:10},expected:"client-fps"},{name:"jitter 40 ms (2× = 80 ms)",sample:{...l,jitterMs:40},expected:"jitter"},{name:"hitch 99 ms below threshold",sample:{...l,serverHitchMs:99},expected:"rtt"},{name:"largest score wins (hitch 120 vs 20 fps frame 33.3)",sample:{...l,clientFps:20,serverHitchMs:120},expected:"server-hitch"},{name:"largest score wins (TCP stall 190 vs 18 fps frame 38.9)",sample:{...l,transport:"tcp",lossPct:1.5,tcpStallMs:190,clientFps:18},expected:"tcp-hol"}];let c=null;for(const e of r){const i=p({...e.sample});if(i!==e.expected){c=`${e.name}: expected "${e.expected}", got ${JSON.stringify(i)}.`;break}}n.causes=c?{passed:!1,detail:`${c} Check threshold comparisons (>=), the TCP+loss guard, and pick the largest score among sources over threshold.`}:{passed:!0,detail:`All ${r.length} diagnosis cases pass, including both TCP stall guards and threshold boundaries.`}}catch(l){n.causes={passed:!1,detail:`Threw: ${w(l)}`}}const h={};if(typeof p!="function")n.tickets={passed:!1,detail:"Expected a function named diagnoseLag(sample) before tickets can be classified."};else try{const l=[];for(const r of te){const c=p({...r.sample});h[r.id]=c,c!==r.truth&&l.push(`${r.id} (${r.short}) expected "${r.truth}", got ${JSON.stringify(c)}`)}n.tickets=l.length?{passed:!1,detail:`${l.join("; ")}. Look at the sample numbers, not just the player's wording.`}:{passed:!0,detail:"All four support tickets land on the right cause: low client FPS, server hitch, TCP head-of-line stall, and Wi-Fi jitter."}}catch(l){n.tickets={passed:!1,detail:`Threw: ${w(l)}`}}return L(a,n,void 0,{ticketDiagnoses:h,ticketTruth:Object.fromEntries(te.map(l=>[l.id,l.truth])),thresholds:yt})}function ds(o){const a=I["same-inputs-same-world"];let t;try{t=F(o,["TURN_BUFFER","arrivesInTime","canAdvance"])}catch(e){return C(a,w(e))}const n={},s=t.arrivesInTime,p=t.canAdvance,h=t.TURN_BUFFER,l=typeof h=="number"&&Number.isFinite(h),r=l?h:Number.NaN;if(typeof s!="function")n.arrives={passed:!1,detail:"Expected a function named arrivesInTime(latencyMs, bufferTurns)."};else try{const e=[[0,0,!0],[200,1,!0],[201,1,!1],[320,2,!0],[400,2,!0],[401,2,!1],[150,2,!0],[420,2,!1]];let i=null;for(const[d,u,f]of e){const y=s(d,u);if(!!y!==f){i=`arrivesInTime(${d}, ${u}) should be ${f}, got ${JSON.stringify(y)}.`;break}}n.arrives=i?{passed:!1,detail:`${i} A command sent bufferTurns ahead reaches its turn only when latencyMs <= bufferTurns × 200.`}:{passed:!0,detail:"Latency exactly at the scheduling window arrives in time; one millisecond over is late."}}catch(e){n.arrives={passed:!1,detail:`Threw: ${w(e)}`}}if(!l)n.buffer={passed:!1,detail:`TURN_BUFFER must be a number — got ${JSON.stringify(h)}.`};else{let e=!0,i="";if(typeof s=="function")try{const d=!!s(320,r),u=!s(401,r);(!d||!u)&&(e=!1,i=` With TURN_BUFFER = ${A(r)}, 320 ms ${d?"arrives":"arrives late"} and 401 ms ${u?"is late":"is treated as on time"}.`)}catch(d){e=!1,i=` arrivesInTime() threw while checking the budget: ${w(d)}`}E(r,2,1e-9)&&e?n.buffer={passed:!0,detail:"TURN_BUFFER = 2 turns (400 ms at 200 ms per turn): 320 ms jitter fits, and the added delay is within the 400 ms budget."}:E(r,2,1e-9)?n.buffer={passed:!1,detail:`TURN_BUFFER is 2, but arrivesInTime() disagrees at the boundary.${i}`}:n.buffer={passed:!1,detail:`TURN_BUFFER is ${A(r)}. Two turns of 200 ms (400 ms) cover 320 ms and stay at the 400 ms budget; fewer misses the deadline, more exceeds the delay budget.${i}`}}if(typeof p!="function")n.control={passed:!1,detail:"Expected a function named canAdvance(donePeers, peerCount)."};else try{const e=[[0,0,!1],[1,0,!1],[0,2,!1],[1,2,!1],[2,2,!0],[4,4,!0],[3,4,!1],[2,3,!1]];let i=null;for(const[d,u,f]of e){const y=p(d,u);if(!!y!==f){i=`canAdvance(${d}, ${u}) should be ${f}, got ${JSON.stringify(y)}.`;break}}n.control=i?{passed:!1,detail:`${i} A turn advances only when there is a match (peerCount > 0) and donePeers >= peerCount.`}:{passed:!0,detail:"One peer waiting stalls the turn; all peers done advances it; an empty match never advances."}}catch(e){n.control={passed:!1,detail:`Threw: ${w(e)}`}}let c={};try{if(!l)n.lockstep={passed:!1,detail:"A finite TURN_BUFFER is needed before the lockstep simulation can run."};else{const e=xt(r,!0),i=e.turns.every(f=>f.status==="ok"),d=e.turns.every(f=>f.checksumA===f.checksumB),u=e.turns.length===Ae&&e.stalls===0&&e.desyncTurns===0&&i&&d;c={bufferTurns:r,windowMs:r*200,stalls:e.stalls,desyncTurns:e.desyncTurns,turns:e.turns.length,finalChecksumA:e.turns.at(-1)?.checksumA??"",finalChecksumB:e.turns.at(-1)?.checksumB??""},n.lockstep={passed:u,detail:u?`${e.turns.length} turns with ${e.stalls} stalls and ${e.desyncTurns} desyncs: both peers produce the same checksum on every turn.`:`${e.stalls} stall(s) and ${e.desyncTurns} desync(s) across ${e.turns.length} turns with a ${A(r*200)} ms window. A 2-turn buffer keeps both peers in sync with zero stalls.${d?"":" Checksums differ between peers."}`}}}catch(e){n.lockstep={passed:!1,detail:`Threw: ${w(e)}`}}return L(a,n,void 0,{...c,maxLatencyMs:bt,latencyMinMs:Math.min(...V,...G)})}function cs(o){const a=I["packet-channel"];let t;try{t=F(o,["REDUNDANCY","buildPacket","applyInputPacket"])}catch(e){return C(a,w(e))}const n={},s=t.REDUNDANCY,p=typeof s=="number"&&Number.isFinite(s),h=p?s:Number.NaN,l=t.buildPacket,r=t.applyInputPacket;if(typeof l!="function")n.packet={passed:!1,detail:"Expected a function named buildPacket(inputs, redundancy)."};else try{const e=[{seq:1,dx:1,dy:0},{seq:2,dx:1,dy:1},{seq:3,dx:0,dy:1},{seq:4,dx:-1,dy:0},{seq:5,dx:1,dy:0}],i=JSON.stringify(e),d=l(e,3);let u=null;if(!d||typeof d!="object"||!Array.isArray(d.inputs))u="buildPacket() must return { seq, inputs: [...] }.";else if(JSON.stringify(e)!==i)u="buildPacket() mutated the inputs array.";else{const f=d.inputs.map(y=>y.seq);d.seq!==5||f.join(",")!=="3,4,5"?u=`Expected seq 5 with inputs [3, 4, 5], got seq ${JSON.stringify(d.seq)} with [${f.join(", ")}].`:d.inputs.some(y=>e.some(m=>m===y))?u="buildPacket() reused input objects instead of copying them.":(d.inputs[0].dx=99,e[2].dx!==0&&(u="Mutating the returned packet also changed the original inputs."))}if(!u){const f=l(e.slice(0,2).map(m=>({...m})),3),y=l([],3);!f||!Array.isArray(f.inputs)||f.inputs.map(m=>m.seq).join(",")!=="1,2"?u="When fewer inputs exist than redundancy, buildPacket() should carry all of them.":(!y||!Array.isArray(y.inputs)||y.inputs.length!==0)&&(u="buildPacket([], 3) should return an empty inputs array.")}n.packet=u?{passed:!1,detail:`${u} Copy each of the last redundancy inputs, oldest first, without mutating the source.`}:{passed:!0,detail:"Packet carries the three newest inputs [3, 4, 5] oldest → newest, copies them, and handles short/empty histories."}}catch(e){n.packet={passed:!1,detail:`Threw: ${w(e)}`}}if(typeof r!="function")n.dedupe={passed:!1,detail:"Expected a function named applyInputPacket(state, packet)."};else try{const e=(u,f)=>{const y=r(u,f);if(!y||typeof y!="object")throw new Error("applyInputPacket() must return the state object.");return y},i=u=>({passed:!1,detail:u});let d=ne();if(d=e(d,{seq:2,inputs:[{seq:1,dx:1,dy:0},{seq:2,dx:1,dy:0}]}),d.acked!==2||d.dx!==2||d.dy!==0)n.dedupe=i(`After packet with inputs 1,2 expected acked 2 / dx 2 / dy 0, got acked ${d.acked} / dx ${d.dx} / dy ${d.dy}.`);else if(d=e(d,{seq:2,inputs:[{seq:1,dx:1,dy:0},{seq:2,dx:1,dy:0}]}),d.acked!==2||d.dx!==2||d.dy!==0)n.dedupe=i(`Re-applying the same packet double-counted input: expected dx 2, got dx ${d.dx} with acked ${d.acked}. Ignore seq <= acked and already-seen duplicates.`);else if(d=e(d,{seq:4,inputs:[{seq:2,dx:1,dy:0},{seq:3,dx:0,dy:1},{seq:4,dx:1,dy:0}]}),d=e(d,{seq:5,inputs:[{seq:5,dx:1,dy:0},{seq:5,dx:1,dy:0}]}),d.acked!==5||d.dx!==4||d.dy!==1)n.dedupe=i(`After duplicates and packet 3,4,5 expected acked 5 / dx 4 / dy 1, got acked ${d.acked} / dx ${d.dx} / dy ${d.dy}. Every input must be applied at most once.`);else{let u=ne();if(u=e(u,{seq:3,inputs:[{seq:3,dx:0,dy:2}]}),u.acked!==0||u.dx!==0||u.dy!==2)n.dedupe=i(`Out-of-order input 3 should apply its movement (dx 0 / dy 2) but leave acked at 0 while 1 and 2 are missing; got acked ${u.acked} / dx ${u.dx} / dy ${u.dy}.`);else{u=e(u,{seq:1,inputs:[{seq:1,dx:2,dy:0}]});const f={...u};u=e(u,{seq:3,inputs:[{seq:1,dx:9,dy:9},{seq:2,dx:0,dy:1},{seq:3,dx:9,dy:9}]}),f.acked!==1||f.dx!==2||f.dy!==2||u.acked!==3||u.dx!==2||u.dy!==3?n.dedupe=i(`Filling the gap expected acked 1 after input 1, then acked 3 / dx 2 / dy 3 after input 2 and duplicate 3s. Got acked ${u.acked} / dx ${u.dx} / dy ${u.dy}. Advance acked only while seen[acked + 1] exists and never re-apply old inputs.`):n.dedupe={passed:!0,detail:"Duplicates inside and across packets apply once, seq <= acked is ignored, and acked only advances through contiguous sequence numbers."}}}}catch(e){n.dedupe={passed:!1,detail:`Threw: ${w(e)}`}}let c={};try{if(!p)n.recovery={passed:!1,detail:`REDUNDANCY must be a finite number — got ${JSON.stringify(s)}.`};else if(typeof l!="function"||typeof r!="function")n.recovery={passed:!1,detail:"buildPacket() and applyInputPacket() are needed to run the lossy channel."};else{const e=At((d,u)=>l(d,u),(d,u)=>r(d,u),h),i=h===ae&&e.ok&&e.recovered===Oe.length&&e.missing===0&&e.state.acked===24&&e.state.dx===e.expected.dx&&e.state.dy===e.expected.dy;if(c={redundancy:h,ok:e.ok,recovered:e.recovered,missing:e.missing,lostSeqs:e.lostSeqs,acked:e.state.acked,dx:e.state.dx,dy:e.state.dy,expectedDx:e.expected.dx,expectedDy:e.expected.dy,sentPackets:e.sentPackets.length,packetAt8:e.sentPackets[7]?.inputs.map(d=>d.seq)??[],packetAt9:e.sentPackets[8]?.inputs.map(d=>d.seq)??[]},i)n.recovery={passed:!0,detail:"REDUNDANCY = 3 recovers both lost packets in the burst: packet 8 carries 6, 7, 8, and all 24 inputs apply exactly once with acked 24 and matching totals."};else if(h!==ae)n.recovery={passed:!1,detail:`REDUNDANCY is ${A(h)} (recovered ${e.recovered}/${e.lostSeqs.length}, missing ${e.missing}, acked ${e.state.acked}/24). ${h<ae?"Two consecutive packets are lost (ticks 6 and 7), so the next packet must carry inputs 6, 7 and 8: three consecutive inputs.":"The burst recovers, but 3 is the smallest payload that survives two consecutive losses; anything larger spends extra bytes on every packet."}`};else{const d=e.ok?"the lossy channel did not match all expected totals":`the final state does not match the expected totals (acked ${e.state.acked}/24, dx ${e.state.dx}/${e.expected.dx}, dy ${e.state.dy}/${e.expected.dy})`;n.recovery={passed:!1,detail:`REDUNDANCY = 3, but ${d}. Fix buildPacket()/applyInputPacket() so every one of the 24 inputs applies exactly once after losses at ticks 6, 7 and 15.`}}}}catch(e){n.recovery={passed:!1,detail:`Threw: ${w(e)}`}}return L(a,n,void 0,c)}function ps(o){const a=I["game-server-lifecycle"];let t;try{t=le(o,a.functionName)}catch(l){return C(a,w(l))}const n={},s=(l,r)=>{const c={state:l.state,players:[...l.players]},e=JSON.stringify(c),i=t(c,{...r});if(JSON.stringify(c)!==e)throw new Error("reduceGameServer() mutated the input server object.");if(!i||typeof i!="object"||typeof i.state!="string"||!Array.isArray(i.players)||!i.players.every(d=>typeof d=="string"))throw new Error("reduceGameServer() must return { state, players: string[] }.");return{state:i.state,players:[...i.players]}},p=(l,r)=>{try{for(const c of l){const e=s(c.server,c.command);if(e.state!==c.expected.state||JSON.stringify(e.players)!==JSON.stringify(c.expected.players)){const i=d=>`${d.state} [${d.players.join(", ")}]`;return{passed:!1,detail:`${c.name}: expected ${i(c.expected)}, got ${i(e)}. ${r}`}}}return{passed:!0,detail:`${l.length} lifecycle cases pass with new objects and no input mutation.`}}catch(c){return{passed:!1,detail:`Threw: ${w(c)}`}}};if(n.lifecycle=p([{name:"Ready + ALLOCATE",server:{state:"Ready",players:[]},command:{type:"ALLOCATE"},expected:{state:"Allocated",players:[]}},{name:"Ready + RESERVE",server:{state:"Ready",players:[]},command:{type:"RESERVE",seconds:60},expected:{state:"Reserved",players:[]}},{name:"Reserved + ALLOCATE",server:{state:"Reserved",players:[]},command:{type:"ALLOCATE"},expected:{state:"Allocated",players:[]}},{name:"Ready + READY",server:{state:"Ready",players:[]},command:{type:"READY"},expected:{state:"Ready",players:[]}},{name:"Allocated + ALLOCATE stays Allocated",server:{state:"Allocated",players:["p1"]},command:{type:"ALLOCATE"},expected:{state:"Allocated",players:["p1"]}},{name:"Allocated + RESERVE stays Allocated",server:{state:"Allocated",players:["p1"]},command:{type:"RESERVE",seconds:60},expected:{state:"Allocated",players:["p1"]}},{name:"Reserved + READY stays Reserved",server:{state:"Reserved",players:[]},command:{type:"READY"},expected:{state:"Reserved",players:[]}},{name:"Allocated + READY reuses server and clears players",server:{state:"Allocated",players:["p1","p2"]},command:{type:"READY"},expected:{state:"Ready",players:[]}}],"ALLOCATE accepts Ready or Reserved; RESERVE accepts only Ready; READY only reuses an Allocated server and clears its lobby."),n.terminal=p([{name:"Unhealthy ignores READY",server:{state:"Unhealthy",players:[]},command:{type:"READY"},expected:{state:"Unhealthy",players:[]}},{name:"Unhealthy ignores ALLOCATE",server:{state:"Unhealthy",players:[]},command:{type:"ALLOCATE"},expected:{state:"Unhealthy",players:[]}},{name:"Unhealthy ignores player connect",server:{state:"Unhealthy",players:[]},command:{type:"PLAYER_CONNECT",playerId:"p1"},expected:{state:"Unhealthy",players:[]}},{name:"Unhealthy ignores EXIT",server:{state:"Unhealthy",players:[]},command:{type:"EXIT"},expected:{state:"Unhealthy",players:[]}},{name:"Unhealthy ignores SHUTDOWN",server:{state:"Unhealthy",players:[]},command:{type:"SHUTDOWN"},expected:{state:"Unhealthy",players:[]}},{name:"Shutdown ignores ALLOCATE",server:{state:"Shutdown",players:[]},command:{type:"ALLOCATE"},expected:{state:"Shutdown",players:[]}},{name:"Shutdown ignores READY",server:{state:"Shutdown",players:[]},command:{type:"READY"},expected:{state:"Shutdown",players:[]}},{name:"Allocated + CRASH → Unhealthy, players cleared",server:{state:"Allocated",players:["p1"]},command:{type:"CRASH"},expected:{state:"Unhealthy",players:[]}},{name:"Allocated + UNHEALTHY → Unhealthy, players cleared",server:{state:"Allocated",players:["p1"]},command:{type:"UNHEALTHY"},expected:{state:"Unhealthy",players:[]}},{name:"Allocated + EXIT → Shutdown, players cleared",server:{state:"Allocated",players:["p1"]},command:{type:"EXIT"},expected:{state:"Shutdown",players:[]}},{name:"Allocated + SHUTDOWN → Shutdown, players cleared",server:{state:"Allocated",players:["p1"]},command:{type:"SHUTDOWN"},expected:{state:"Shutdown",players:[]}}],"Unhealthy and Shutdown are terminal; UNHEALTHY/CRASH move to Unhealthy and EXIT/SHUTDOWN move to Shutdown, clearing active players."),n.lifecycle.passed&&n.terminal.passed)try{const l=c=>({passed:!1,detail:c});let r={state:"Allocated",players:[]};if(r=s(r,{type:"PLAYER_CONNECT",playerId:"p1"}),JSON.stringify(r.players)!=='["p1"]')n.players=l(`First connect should record p1, got [${r.players.join(", ")}].`);else if(r=s(r,{type:"PLAYER_CONNECT",playerId:"p1"}),JSON.stringify(r.players)!=='["p1"]')n.players=l(`Duplicate connect for p1 should be ignored, got [${r.players.join(", ")}].`);else{for(const c of["p2","p3","p4","p5"])r=s(r,{type:"PLAYER_CONNECT",playerId:c});if(JSON.stringify(r.players)!=='["p1","p2","p3","p4"]')n.players=l(`Capacity is 4 and connects should stop there: expected [p1, p2, p3, p4], got [${r.players.join(", ")}].`);else if(r=s(r,{type:"PLAYER_DISCONNECT",playerId:"p2"}),JSON.stringify(r.players)!=='["p1","p3","p4"]')n.players=l(`Disconnect p2 should remove only p2: expected [p1, p3, p4], got [${r.players.join(", ")}].`);else{const c=s({state:"Ready",players:[]},{type:"PLAYER_CONNECT",playerId:"p1"}),e=s({state:"Ready",players:["p1"]},{type:"PLAYER_DISCONNECT",playerId:"p1"}),i=s(r,{type:"READY"});c.players.length!==0||e.players.length!==1?n.players=l("Player connect/disconnect must only be accepted while the server is Allocated."):i.state!=="Ready"||i.players.length!==0?n.players=l(`READY on an Allocated server with players must reset to Ready with an empty list, got ${i.state} [${i.players.join(", ")}].`):n.players={passed:!0,detail:"Connect dedupes, caps at 4 players, disconnect removes only that player, non-Allocated ignores player events, and READY reuse resets the lobby."}}}}catch(l){n.players={passed:!1,detail:`Threw: ${w(l)}`}}else n.players={passed:!1,detail:"Fix the lifecycle and terminal transitions first; player-list checks build on them."};let h={};try{const l=Ie((i,d)=>t(i,d)),r=Ie(Rt);let c=null;for(let i=0;i<r.rows.length;i+=1){const d=r.rows[i],u=l.rows[i];if(!u){c=`Trace stopped early at step ${i+1}.`;break}if(u.error||u.after.state!==d.after.state||JSON.stringify(u.after.players)!==JSON.stringify(d.after.players)){const f=y=>`${y.state} [${y.players.join(", ")}]`;c=`Step ${i+1} (${d.serverId} ${d.command.type}${d.command.playerId?` ${d.command.playerId}`:""}): expected ${f(d.after)}, got ${u.error?`error "${u.error}"`:f(u.after)}.`;break}}const e=l.errors===0&&c===null&&l.rows.length===r.rows.length;n.trace={passed:e,detail:e?`All ${r.rows.length} commands in the trace match the lifecycle: reuse, reserve, duplicate/over-capacity connects, terminal commands and shutdown.`:`${c??`Reducer reported ${l.errors} error(s).`} Compare the trace panel to see the expected state after each command.`},h={traceErrors:l.errors,traceRows:l.rows.map(i=>({stepId:i.stepId,serverId:i.serverId,command:i.command,before:i.before,after:i.after,changed:i.changed,error:i.error??null})),traceSnapshots:l.snapshots}}catch(l){n.trace={passed:!1,detail:`Threw: ${w(l)}`}}return L(a,n,void 0,h)}function Z(o,a){if(!Array.isArray(o)||o.length!==a)return!1;const t=["Ready","Allocated","Reserved","Unhealthy"];return o.every(n=>{if(!n||typeof n!="object")return!1;const s=n;return typeof s.id=="string"&&typeof s.region=="string"&&typeof s.capacity=="number"&&typeof s.state=="string"&&t.includes(s.state)&&(s.matchId===null||typeof s.matchId=="string")})}function Fe(o,a){if(o.length!==a.length)return!1;for(let t=0;t<o.length;t+=1){const n=o[t],s=a[t];if(n.id!==s.id||n.region!==s.region||n.state!==s.state||n.capacity!==s.capacity||n.matchId!==s.matchId)return!1}return!0}function us(o){const a=I["fleet-allocation-autoscaling"];let t;try{t=F(o,["allocate","desiredReplicas"])}catch(e){return C(a,w(e))}const n=t.allocate,s=t.desiredReplicas,p={},h=()=>[{id:"a",region:"eu",state:"Ready",capacity:4,matchId:null},{id:"b",region:"eu",state:"Ready",capacity:8,matchId:null},{id:"c",region:"us",state:"Ready",capacity:8,matchId:null},{id:"d",region:"us",state:"Allocated",capacity:8,matchId:"m0"},{id:"e",region:"eu",state:"Ready",capacity:2,matchId:null}],l=e=>e.map(i=>({...i})),r=(e,i)=>{const d=e.filter(u=>u.state==="Allocated"&&u.matchId===i.matchId);return d.length===0?"none":d.map(u=>u.id).join(" + ")};let c={};if(typeof n!="function")p.selectors={passed:!1,detail:"Expected a function named allocate(fleet, request)."};else try{const e=[{request:{matchId:"m1",partySize:5,selectors:[{region:"us"},{region:"eu"}]},label:"party 5 preferring us (capacity 4 in eu is too small)"},{request:{matchId:"m2",partySize:4,selectors:[{region:"ap"},{region:"eu"}]},label:"party 4 preferring ap then eu (lowest eligible id a)"},{request:{matchId:"m3",partySize:6,selectors:[{region:"eu"}]},label:"party 6 in eu (only b has capacity)"},{request:{matchId:"m4",partySize:3,selectors:[{region:"eu"}]},label:"party 3 in eu (lowest id a)"},{request:{matchId:"m5",partySize:9,selectors:[{region:"us"}]},label:"party 9 (no server has capacity)"},{request:{matchId:"m6",partySize:5,selectors:[]},label:"empty selectors fall back to any region (lowest eligible b)"},{request:{matchId:"m7",partySize:5,selectors:[{region:"ap"},{region:"us"},{region:"eu"}]},label:"selector order beats lower id (us chosen before eu b)"}];let i=null;for(const d of e){const u=h(),f=JSON.stringify(u),y=Dt(h(),d.request),m=n(l(u),{...d.request,selectors:d.request.selectors.map(g=>({...g}))});if(JSON.stringify(u)!==f){i=`allocate() mutated its input fleet on case: ${d.label}.`;break}if(!Z(m,u.length)){i=`allocate() must return a fleet array of ${u.length} server objects on case: ${d.label}.`;break}if(!Fe(m,y)){i=`${d.label}: expected ${r(y,d.request)} allocated, got ${r(m,d.request)}.`;break}}p.selectors=i?{passed:!1,detail:`${i} Walk request.selectors in order; only Ready servers with capacity >= partySize; within the first matching selector pick the lowest id.`}:{passed:!0,detail:"All 7 allocation cases match: selector order, capacity, Ready-only, lowest id, no-fit unchanged, and empty selectors fallback."}}catch(e){p.selectors={passed:!1,detail:`Threw: ${w(e)}`}}if(typeof n!="function")p.nonbooking={passed:!1,detail:"Expected a function named allocate(fleet, request)."};else try{const e=h(),i={matchId:"m-new",partySize:4,selectors:[{region:"us"},{region:"eu"}]},d=JSON.stringify(e),u=n(e,{...i,selectors:i.selectors.map(y=>({...y}))});let f=null;if(JSON.stringify(e)!==d)f="allocate() modified the input fleet; return a new array of new server objects.";else if(!Z(u,e.length))f="allocate() did not return a valid fleet array.";else if(u===e||u.some((y,m)=>y===e[m]))f="allocate() must return a new fleet array with new server objects, not reuse the input objects.";else{const y=u.filter(m=>m.state==="Allocated"&&m.matchId==="m-new");if(y.length!==1||y[0].id!=="c")f=`Expected exactly server c allocated to m-new, got ${r(u,i)}.`;else for(let m=0;m<e.length;m+=1){const g=e[m],x=u[m];if(g.id!==x.id){f=`Server order changed at index ${m} (${g.id} → ${x.id}).`;break}if(g.id==="c"){if(g.state!=="Ready"||g.matchId!==null){f="Server c was already allocated before the request; the test fleet is wrong.";break}continue}if(x.region!==g.region||x.capacity!==g.capacity||x.state!==g.state||x.matchId!==g.matchId){f=`Server ${g.id} should be untouched, but changed to ${x.state} / ${x.matchId}.`;break}}}if(!f){const y=[{id:"x",region:"us",state:"Allocated",capacity:8,matchId:"old-match"},{id:"y",region:"us",state:"Reserved",capacity:8,matchId:null}],m=n(y,{matchId:"m-nope",partySize:2,selectors:[{region:"us"}]});Z(m,2)&&m.some(g=>g.matchId==="m-nope")?f="allocate() booked an Allocated/Reserved server; only Ready servers may be chosen.":Z(m,2)&&!Fe(m,y)&&(f="When no server fits, allocate() should return an unchanged copy of the fleet.")}p.nonbooking=f?{passed:!1,detail:`${f} Never change existing matchIds, never allocate more than one server per request, and never mutate the input.`}:{passed:!0,detail:"One request allocates exactly one fresh server (c), preserves existing matches and untouched servers, and returns new objects."}}catch(e){p.nonbooking={passed:!1,detail:`Threw: ${w(e)}`}}if(typeof s!="function")p.buffer={passed:!1,detail:"Expected a function named desiredReplicas(allocated, buffer, minReplicas, maxReplicas)."};else try{const e=[{allocated:0,buffer:{kind:"absolute",size:2}},{allocated:3,buffer:{kind:"absolute",size:2}},{allocated:3,buffer:{kind:"absolute",size:2},min:6},{allocated:8,buffer:{kind:"absolute",size:2},min:0,max:9},{allocated:0,buffer:{kind:"percentage",percentage:20},min:0,max:10},{allocated:1,buffer:{kind:"percentage",percentage:20}},{allocated:5,buffer:{kind:"percentage",percentage:20}},{allocated:11,buffer:{kind:"percentage",percentage:20}},{allocated:9,buffer:{kind:"percentage",percentage:20},min:0,max:10},{allocated:0,buffer:{kind:"absolute",size:5},min:2,max:6},{allocated:0,buffer:{kind:"absolute",size:0},min:2,max:6},{allocated:4,buffer:{kind:"percentage",percentage:50},min:0,max:10}];let i=null,d=0;for(const u of e){const f=qt(u.allocated,u.buffer,u.min??0,u.max??1/0),y=s(u.allocated,{...u.buffer},u.min??0,u.max??1/0);if(d+=1,typeof y!="number"||!Number.isFinite(y)||!E(y,f,1e-6)){i=`desiredReplicas(${u.allocated}, ${JSON.stringify(u.buffer)}, ${u.min??0}, ${u.max??1/0}) expected ${A(f)}, got ${typeof y=="number"?A(y):String(y)}.`;break}}p.buffer=i?{passed:!1,detail:`${i} Absolute adds size; percentage adds ceil(allocated × percentage / 100); then clamp to [minReplicas, maxReplicas].`}:{passed:!0,detail:`All ${d} buffer cases pass: absolute, percentage ceiling, min clamp and max clamp.`}}catch(e){p.buffer={passed:!1,detail:`Threw: ${w(e)}`}}if(typeof n!="function"||typeof s!="function")p.simulation={passed:!1,detail:"allocate() and desiredReplicas() are both required before the burst simulation can run."};else try{const e=jt((m,g)=>n(m,g),(m,g,x,b)=>Number(s(m,g,x??0,b??1/0))),i=e.rounds.flatMap(m=>m.served),d=new Set(i),u=e.rounds.every(m=>m.desired===m.counts.Allocated+2&&m.servers.length===m.desired),f=e.doubleBooked===0&&e.allPlaced&&e.unplaced===0&&e.placed===e.totalMatches&&i.length===e.totalMatches&&d.size===e.totalMatches&&u,y=u?e.doubleBooked>0?`${e.doubleBooked} double-booking(s) detected.`:e.unplaced>0?`${e.unplaced} of ${e.totalMatches} matches never got a server (max queue ${e.maxQueue}).`:i.length!==d.size?"A match was served more than once.":"":(()=>{const m=e.rounds.find(g=>g.desired!==g.counts.Allocated+2||g.servers.length!==g.desired);return m?`Round ${m.round}: ${m.counts.Allocated} allocated + 2 buffer = ${m.counts.Allocated+2} desired, but autoscaler produced ${m.desired} and the fleet has ${m.servers.length} servers.`:""})();p.simulation={passed:f,detail:f?`All ${e.totalMatches} matches placed exactly once across ${e.rounds.length} rounds with a 2-server Ready buffer maintained every round and 0 double-bookings.`:`Burst failed: ${y} Check selector priority/capacity and desired = allocated + buffer (clamped).`},c={fleetPlaced:e.placed,fleetUnplaced:e.unplaced,fleetDoubleBooked:e.doubleBooked,fleetMaxQueue:e.maxQueue,fleetAllPlaced:e.allPlaced,fleetTotalMatches:e.totalMatches,fleetRounds:e.rounds}}catch(e){p.simulation={passed:!1,detail:`Threw: ${w(e)}`}}return L(a,p,void 0,c)}function hs(o){const a=I["online-schema-change"];let t;try{t=F(o,["readProfile","writeProfile","backfillBatch"])}catch(c){return C(a,w(c))}const n=t.readProfile,s=t.writeProfile,p=t.backfillBatch,h={},l=(c,e,i)=>{const d=JSON.stringify(c);try{const u=n({...c},e);return JSON.stringify(c)!==d?`readProfile() mutated the row for ${e}.`:i==="throw"?`${e} should throw when its required column is missing, but returned ${JSON.stringify(u)}.`:u!==i?`${e} on ${JSON.stringify(c)} expected ${JSON.stringify(i)}, got ${JSON.stringify(u)}.`:null}catch(u){return JSON.stringify(c)!==d?`readProfile() mutated the row for ${e}.`:i!=="throw"?`${e} on ${JSON.stringify(c)} threw "${w(u)}" instead of returning ${JSON.stringify(i)}.`:null}};if(typeof n!="function")h.reads={passed:!1,detail:"Expected a function named readProfile(row, appVersion)."};else try{const c={id:1,display_name:"Old",displayName:"New"},e={id:2,display_name:"Legacy"},i={id:3,displayName:"Fresh"},d={id:4,display_name:"Fallback",displayName:null},f=[l(c,"v1","Old"),l(c,"v2","Old"),l(c,"v3","New"),l(c,"v4","New"),l(e,"v1","Legacy"),l(e,"v2","Legacy"),l(e,"v3","Legacy"),l(e,"v4","throw"),l(i,"v1","throw"),l(i,"v2","throw"),l(i,"v3","Fresh"),l(i,"v4","Fresh"),l(d,"v3","Fallback")].find(y=>y!==null)??null;h.reads=f?{passed:!1,detail:`${f} v1/v2 read display_name; v3 prefers displayName and falls back to display_name only when it is null/missing; v4 requires displayName. Throw when a needed column is absent.`}:{passed:!0,detail:"All 13 read cases pass: v1/v2 use old, v3 prefers new with old fallback, v4 uses new, and missing required columns throw."}}catch(c){h.reads={passed:!1,detail:`Threw: ${w(c)}`}}if(typeof s!="function")h.writes={passed:!1,detail:"Expected a function named writeProfile(row, appVersion, name)."};else try{const c=(y,m,g,x)=>{const b=JSON.stringify(y);try{const S=s({...y},m,g);return JSON.stringify(y)!==b?`writeProfile() mutated the input row for ${m}.`:x==="throw"?`${m} should throw when a required column is missing, but returned ${JSON.stringify(S)}.`:!S||typeof S!="object"||S===y?`${m} should return a new row object.`:JSON.stringify(S)!==JSON.stringify(x)?`${m} write on ${JSON.stringify(y)} expected ${JSON.stringify(x)}, got ${JSON.stringify(S)}.`:null}catch(S){return JSON.stringify(y)!==b?`writeProfile() mutated the input row for ${m}.`:x!=="throw"?`${m} write on ${JSON.stringify(y)} threw "${w(S)}" instead of producing ${JSON.stringify(x)}.`:null}},e={id:1,display_name:"Old",displayName:"New"},i={id:2,display_name:"Old"},d={id:3,displayName:"New"},f=[c(e,"v1","A",{id:1,display_name:"A",displayName:"New"}),c(e,"v2","B",{id:1,display_name:"B",displayName:"B"}),c(e,"v3","C",{id:1,display_name:"C",displayName:"C"}),c(e,"v4","D",{id:1,display_name:"Old",displayName:"D"}),c(i,"v1","E",{id:2,display_name:"E"}),c(i,"v2","F","throw"),c(i,"v3","F","throw"),c(i,"v4","F","throw"),c(d,"v1","G","throw"),c(d,"v2","G",{id:3,displayName:"G"}),c(d,"v3","G",{id:3,displayName:"G"}),c(d,"v4","G",{id:3,displayName:"G"}),c({id:4,display_name:null,displayName:null},"v3","H",{id:4,display_name:"H",displayName:"H"})].find(y=>y!==null)??null;h.writes=f?{passed:!1,detail:`${f} v1 writes old only; v2/v3 write new and also old when the old column exists; v4 writes new only. Throw when a column the version must write is missing, and never invent a dropped column.`}:{passed:!0,detail:"All 13 write cases pass: v1 old-only, v2/v3 dual-write when old exists, v4 new-only, dropped columns rejected, unchanged columns preserved."}}catch(c){h.writes={passed:!1,detail:`Threw: ${w(c)}`}}if(typeof p!="function")h.backfill={passed:!1,detail:"Expected a function named backfillBatch(rows, cursor, limit)."};else try{const c=[{id:5,display_name:"E"},{id:2,display_name:"B",displayName:null},{id:7,display_name:null,displayName:null},{id:1,display_name:"A",displayName:"A"},{id:6,display_name:"F",displayName:"F"},{id:3,display_name:"C",displayName:"Stale"},{id:4,display_name:null,displayName:"D"}],e=JSON.stringify(c),i=(f,y)=>{const m=p(c.map(g=>({...g})),f,y);if(!m||typeof m!="object"||!Array.isArray(m.updates)||m.nextCursor!==null&&typeof m.nextCursor!="number"||typeof m.done!="boolean")throw new Error("backfillBatch() must return { updates, nextCursor, done }.");return m},d=f=>f.map(y=>`${y.id}:${y.displayName}`).sort().join("|");let u=null;try{const f=i(null,3);if(f.nextCursor!==3||f.done!==!1||d(f.updates)!=="2:B|3:C")u=`Batch 1 (cursor null, limit 3) expected updates [2:B, 3:C], nextCursor 3, done false; got [${d(f.updates)}], nextCursor ${String(f.nextCursor)}, done ${f.done}.`;else{const y=i(3,3);if(y.nextCursor!==6||y.done!==!1||d(y.updates)!=="5:E")u=`Batch 2 (cursor 3, limit 3) expected updates [5:E] (old null on id 4 skipped), nextCursor 6, done false; got [${d(y.updates)}], nextCursor ${String(y.nextCursor)}, done ${y.done}.`;else{const m=i(6,3);if(m.nextCursor!==7||m.done!==!0||m.updates.length!==0)u=`Batch 3 (cursor 6, limit 3) expected no updates, nextCursor 7, done true; got [${d(m.updates)}], nextCursor ${String(m.nextCursor)}, done ${m.done}.`;else{const g=i(7,3);if(g.nextCursor!==7||g.done!==!0||g.updates.length!==0)u=`Call past the end (cursor 7) expected no updates, nextCursor kept at 7, done true; got [${d(g.updates)}], nextCursor ${String(g.nextCursor)}, done ${g.done}.`;else{let x=null;const b=[];let S=0,T=!1,_=null;for(;!T&&S<10;){S+=1;const P=i(x,2);if(P.nextCursor===x&&!P.done){u=`Cursor stuck at ${String(x)} during limit-2 walk.`;break}b.push(...P.updates.map(N=>`${N.id}:${N.displayName}`)),x=P.nextCursor,_=P.nextCursor,T=P.done}const J=[...b].sort().join("|");!u&&(J!=="2:B|3:C|5:E"||_!==7)&&(u=`Limit-2 walk expected updates [2:B, 3:C, 5:E] ending at cursor 7, got [${b.join("|")}] ending at ${String(_)}.`)}}}}}catch(f){u=`backfillBatch() threw: ${w(f)}`}JSON.stringify(c)!==e&&(u="backfillBatch() mutated the input rows array."),h.backfill=u?{passed:!1,detail:`${u} Sort by id, resume after cursor, scan at most limit rows, update rows where displayName differs from display_name (old non-null), return last scanned id as nextCursor and done when nothing remains.`}:{passed:!0,detail:"Backfill resumes by cursor, copies missing and stale values (including a missing displayName key), skips null old values, keeps its cursor when nothing remains, and reports done at the end."}}catch(c){h.backfill={passed:!1,detail:`Threw: ${w(c)}`}}let r={};try{const c=Le(Pe,n??(()=>{throw new Error("readProfile is not defined")}),s??(()=>{throw new Error("writeProfile is not defined")}),p??(()=>{throw new Error("backfillBatch is not defined")})),e=Le(Wt,n??(()=>{throw new Error("readProfile is not defined")}),s??(()=>{throw new Error("writeProfile is not defined")}),p??(()=>{throw new Error("backfillBatch is not defined")})),i=c.passed&&c.totalErrors===0&&c.totalMismatches===0&&c.finalComplete&&c.steps.length===Pe.length&&c.steps.every(m=>m.passed),d=c.steps[2],u=!!d&&d.backfillBatches>=3&&d.backfillUpdated>0&&d.rowsWithNew===8,f=!e.passed&&e.totalErrors+e.totalMismatches>0;let y="";if(i)u?f||(y="The unsafe plan should fail (v1 still live when display_name is dropped), but it reported success."):y=`Backfill step processed ${d?.backfillBatches??0} batch(es), updated ${d?.backfillUpdated??0} row(s), and left ${d?.rowsWithNew??0}/8 rows with displayName.`;else{const m=c.steps.find(g=>!g.passed);y=m?`${m.title}: ${m.issue??`${m.errors} error(s), ${m.mismatches} mismatch(es)`}.`:`Safe plan did not finish cleanly (errors ${c.totalErrors}, mismatches ${c.totalMismatches}, finalComplete ${c.finalComplete}).`}h.plan={passed:i&&u&&f,detail:i&&u&&f?"All six deploy steps serve v1–v4 mixed traffic with 0 errors and 0 mismatches, backfill completes in 3 batches, and the unsafe drop-first plan is caught failing.":`${y} Follow expand → dual-write → batched backfill → read cutover → stop old writes → contract.`},r={schemaSafe:{passed:c.passed,totalErrors:c.totalErrors,totalMismatches:c.totalMismatches,finalComplete:c.finalComplete,steps:c.steps,rowSnapshots:c.rowSnapshots,finalRows:c.finalRows},schemaUnsafe:{passed:e.passed,totalErrors:e.totalErrors,totalMismatches:e.totalMismatches,finalComplete:e.finalComplete,steps:e.steps,rowSnapshots:e.rowSnapshots,finalRows:e.finalRows}}}catch(c){h.plan={passed:!1,detail:`Threw: ${w(c)}`}}return L(a,h,void 0,r)}function fs(o,a){try{return o==="predict-input"?es(a):o==="reconcile-and-replay"?ts(a):o==="feel-the-lag-fix"?ss(a):o==="tick-rate-fix"?as(a):o==="interpolation-fix"?ns(a):o==="lag-compensation-fix"?rs(a):o==="rubber-band-fix"?is(a):o==="network-diagnosis"?ls(a):o==="same-inputs-same-world"?ds(a):o==="packet-channel"?cs(a):o==="game-server-lifecycle"?ps(a):o==="fleet-allocation-autoscaling"?us(a):o==="online-schema-change"?hs(a):{ok:!1,fatal:`Unknown suite: ${o}`,checks:[]}}catch(t){const n=I[o];return C(n,`Unexpected error: ${w(t)}`)}}self.onmessage=o=>{const{id:a,suiteId:t,code:n}=o.data,s=fs(t,n);self.postMessage({id:a,result:s})}})();
