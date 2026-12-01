import { describe, expect, it } from "vitest";
import { createUploadSlots } from "@/lib/document-parsers/upload-media";

/**
 * The semaphore behind concurrent image uploads. A bug here does not show up
 * as a wrong result, it shows up as a document parse that never finishes, so
 * the cases below are the two ways that happens: letting too many uploads run
 * at once (memory) and failing to hand a slot on (deadlock).
 */
describe("createUploadSlots", () => {
  /** Runs `count` tasks through `slots`, recording peak overlap. */
  async function runTasks(max: number, count: number) {
    const slots = createUploadSlots(max);
    let active = 0;
    let peak = 0;
    const releases: (() => void)[] = [];

    const tasks = Array.from({ length: count }, async () => {
      await slots.acquire();
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
      slots.release();
    });

    // Let everything that can start, start, then drain one task at a time so
    // each release is observed to admit exactly one waiter.
    const settled = Promise.all(tasks);
    for (let drained = 0; drained < count; drained++) {
      await Promise.resolve();
      await Promise.resolve();
      releases.shift()?.();
    }
    await settled;

    return peak;
  }

  it("never runs more than `max` tasks at once", async () => {
    expect(await runTasks(3, 12)).toBe(3);
  });

  it("admits fewer tasks than slots without blocking", async () => {
    expect(await runTasks(6, 2)).toBe(2);
  });

  it("completes every task, so no waiter is stranded", async () => {
    const slots = createUploadSlots(2);
    let done = 0;

    await Promise.all(
      Array.from({ length: 20 }, async () => {
        await slots.acquire();
        try {
          await Promise.resolve();
          done++;
        } finally {
          slots.release();
        }
      })
    );

    expect(done).toBe(20);
  });

  it("keeps handing out slots after a task throws, given release in a finally", async () => {
    const slots = createUploadSlots(1);

    await expect(
      (async () => {
        await slots.acquire();
        try {
          throw new Error("upload failed");
        } finally {
          slots.release();
        }
      })()
    ).rejects.toThrow("upload failed");

    // Would hang forever if the failed task had kept its slot.
    await expect(slots.acquire()).resolves.toBeUndefined();
    slots.release();
  });
});
