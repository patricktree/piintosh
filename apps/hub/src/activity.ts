import type { Machine, Report } from "@piintosh/activity-contracts";

const OFFLINE_MS = 45_000;
const HEARTBEAT_MS = 15_000;

type Listener = (machines: Machine[]) => void;

export class ActivityHub {
  private readonly latest = new Map<string, Report & { lastSeen: number }>();
  private readonly listeners = new Set<Listener>();
  private timer?: ReturnType<typeof setTimeout>;

  report(report: Report) {
    this.latest.set(report.machine, { ...report, lastSeen: Date.now() });
    this.publish();
  }

  snapshot(now = Date.now()): Machine[] {
    return Array.from(this.latest.values(), (record) => ({
      ...record,
      online: now - record.lastSeen < OFFLINE_MS,
    }));
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    if (this.listeners.size === 1) {
      this.publish();
    } else {
      listener(this.snapshot());
    }

    return () => {
      this.listeners.delete(listener);
      if (!this.listeners.size) {
        clearTimeout(this.timer);
      }
    };
  }

  private publish() {
    if (!this.listeners.size) {
      return;
    }
    clearTimeout(this.timer);
    const now = Date.now();
    const snapshot = this.snapshot(now);
    // Even when another machine reports frequently, don't delay an expiry.
    let delay = HEARTBEAT_MS;
    for (const machine of snapshot) {
      if (machine.online) {
        delay = Math.min(delay, machine.lastSeen + OFFLINE_MS - now);
      }
    }
    this.timer = setTimeout(() => this.publish(), delay);
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}
