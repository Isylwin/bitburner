import type { NS } from "@ns"

const weaken_arg = 'weaken'
const grow_arg = 'grow'
const hack_arg = 'hack'
const once_arg = 'o'
const delay_arg = 'd'
const batch_arg = 'b'
const interval_arg = 'i'
const parent_arg = 'p'

export const HGW_RAM = 1.75;
export const WEAKEN_ARG = weaken_arg;
export const GROW_ARG = grow_arg;
export const HACK_ARG = hack_arg;
export const ONCE_FLAG = '-' + once_arg;
export const DELAY_FLAG = '-' + delay_arg;
export const BATCH_FLAG = '-' + batch_arg;
export const INTERVAL_FLAG = '-' + interval_arg;
export const PARENT_FLAG = '-' + parent_arg;

export async function main(ns: NS) {
  ns.ramOverride(1.75);

  const fn_name = ns.args[0] as string;
  const target = ns.args[1] as string;
  const end_time_ms = ns.args[2] as number; // use third param to encode expected end time
  const options = ns.flags([
    ["o", false], // Only execute once
    ["d", 0], // Initial delay (milliseconds) to wait for before executing action
    ["i", 0], // Interval (milliseconds) to wait before executing action again
    ["b", 0], // Time (milliseconds) a single batch has to take 
    ["p", 0], // PID of the parent process
  ])

  ns.disableLog('ALL');
  ns.enableLog(fn_name);

  const run_once = options.o as boolean;
  const delay = options.d as number;
  const interval = options.i as number;
  const batch_time = options.b as number;

  const actions: Record<'hack' | 'grow' | 'weaken', (t: string) => Promise<number | void>> = {
    hack: (t) => ns.hack(t),
    grow: (t) => ns.grow(t),
    weaken: (t) => ns.weaken(t),
  };

  if (run_once) {
    ns.printf("INFO Only running %s once", fn_name);
  } else {
    ns.printf("INFO Running %s in forever loop", fn_name);
  }

  let runner = Date.now();
  if (delay > 0) {
    ns.printf("INFO Sleeping %d milliseconds for initial delay", delay);
    await ns.sleep(delay);
  }

  if (run_once) {
    await actions[fn_name as 'hack' | 'grow' | 'weaken'](target);
    ns.printf("INFO Finished script execution at %d", Date.now());
    ns.exit();
  }

  let start = -1;
  let end = -1;
  let delta = -1;
  runner += delay;



  while (true) {
    start = Date.now();

    if (delta < -50) {
      await ns.sleep(-delta);
      delta = 0; // Delta has been slept - don't sleep again after func exec
    }

    await actions[fn_name as 'hack' | 'grow' | 'weaken'](target);
    //ns.printf("INFO finished execution at %d", Date.now());

    if (interval > 0) {

      // if (start > -1 && batch_time > 0 && delta > 20) {
      //   actual_interval = interval - delta
      // }
      //ns.printf("INFO Sleeping for %d milliseconds", interval - delta);
      await ns.sleep(interval - delta);
    }

    if (batch_time > 0) {
      end = Date.now();
      runner += batch_time;
      delta = end - runner;
      ns.printf("INFO EXEC_TIME=%d, BATCH_TIME=%d, RUNNER=%d, END=%d, DELTA=%d", end - start, batch_time, runner, end, delta);
    }
  }

}
