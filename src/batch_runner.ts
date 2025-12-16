import type { NS } from "@ns"

import { crawl_all } from 'utils/crawler'
import { crack_all } from 'utils/port'
import { format_money } from 'utils/format'
import { Target, find_targets } from 'check'
import { HGW_RAM, WEAKEN_ARG, GROW_ARG, HACK_ARG, DELAY_FLAG, BATCH_FLAG, INTERVAL_FLAG } from 'utils/hgw'

export function autocomplete(data: any, args: any[]) {
  return [...data.servers];
}

const home = 'home';
const steal_percent = 0.75;
const grow_smudge_percent = steal_percent * 0.07;

const program = 'utils/hgw.ts'
const program_ram = HGW_RAM

const weaken_arg = WEAKEN_ARG
const grow_arg = GROW_ARG
const hack_arg = HACK_ARG
const delay_arg = DELAY_FLAG
const batch_arg = BATCH_FLAG
const interval_arg = INTERVAL_FLAG

const buffer = 200;
const BATCH_LIMIT = 15;

function term_print(ns: NS, quiet: boolean) {
  function _inner(message: string, ...values: any[]) {
    if (quiet) {
      ns.printf(message, ...values);
    } else {
      ns.tprintf(message, ...values);
    }
  }
  return _inner
}

export async function main(ns: NS) {
  ns.disableLog('ALL');
  const target = ns.args[0] as string;

  const options = ns.flags([
    ['l', BATCH_LIMIT], // batch limit
    ['h', home],  // host
    ['q', false], // quiet
  ])

  const batch_limit = options.l as number;
  const host = options.h as string;
  const quiet = options.q as boolean;
  const log_statement = term_print(ns, quiet);

  const cores = ns.getServer(host).cpuCores;
  if (!is_ready(ns, target)) {
    log_statement("ERROR '%s' is not ready for batch hacking!", target);
    ns.exit();
  }

  const p = ns.hackAnalyze(target);
  const hack_threads = Math.ceil(steal_percent / p);
  const hack_sec_increase = ns.hackAnalyzeSecurity(hack_threads, target);

  const weaken_threads_hack = calc_weaken_threads(ns, hack_sec_increase, cores);
  
  // Adjust steal_percent by small amount to account for inaccuracies 
  const mult = 1 / (Math.max(1 - steal_percent - grow_smudge_percent, 0.01))
  const grow_threads = Math.ceil(ns.growthAnalyze(target, mult, cores));
  log_statement("INFO mult=%.2f", mult);

  const grow_sec_increase = ns.growthAnalyzeSecurity(grow_threads, undefined, cores);
  const weaken_threads_grow = calc_weaken_threads(ns, grow_sec_increase, cores);

  const ram_cost_patch = (weaken_threads_grow + grow_threads + weaken_threads_hack) * program_ram;
  const ram_cost_batch = (weaken_threads_grow + weaken_threads_hack + hack_threads + grow_threads) * program_ram;
  log_statement("INFO Will need %s RAM to run threads: weaken_grow=%d weaken_hack=%d hack=%d grow=%d", ns.formatRam(ram_cost_batch), weaken_threads_grow, weaken_threads_hack, hack_threads, grow_threads);

  // hack   --bbbbbbbbs-fbbbbfbbb 
  // weak_h -s-----------fbbbbfbb 
  // grow   --bbbbs-------fbbbbfb
  // weak_g --bbs----------fbbbbf
  const weaken_time = ns.getWeakenTime(target);
  const hack_time = ns.getHackTime(target);
  const grow_time = ns.getGrowTime(target);
  const batch_time = weaken_time + 20; // Smudge batch time a bit to allow weaken scripts some breathing room

  const hack_delay = weaken_time - hack_time - buffer;
  const grow_delay = weaken_time - grow_time + buffer;
  const weak_delay = 2 * buffer;

  const hack_interval = weaken_time - hack_time;
  const grow_interval = weaken_time - grow_time;

  log_statement("INFO Every batch should finish in %s", ns.tFormat(batch_time));

  // TODO free ram util function needed!!!
  const free_ram = ns.getServerMaxRam(host) - ns.getServerUsedRam(host) - 64;
  if (free_ram < (ram_cost_batch + ram_cost_patch)) {
    log_statement("ERROR '%s' does not have enough free ram! (%s/%s req)", host, ns.formatRam(free_ram), ns.formatRam(ram_cost_batch + ram_cost_patch));
    ns.exit();
  }

  const batch_ram_space = Math.floor((free_ram - ram_cost_patch) / ram_cost_batch);
  const batch_delay = 4 * buffer;
  const batch_delay_space = Math.floor(batch_time / batch_delay) - 2; //Need 1 'batch' for monitoring, 1 'batch' for patching

  log_statement("INFO '%s' has space for (%d RAM | %d Time) batches", target, batch_ram_space, batch_delay_space);

  const batches = Math.min(batch_ram_space, batch_delay_space - 1, batch_limit);

  log_statement("INFO Starting %d batches (%s RAM) with a delay of %d milliseconds between", batches, ns.formatRam(ram_cost_batch * batches), batch_delay);
  let pids = []

  //let booper_d = 0;
  //let booper_e = 0;
  let delta_b = 0;
  let runner_b = 0;
  let start = Date.now();
  
  // Run one more loop than batches to throw in a patch
  for (let i=0; i < batches + 1; i++) {
    const now = Date.now();
    delta_b = now - start;
    
    let actual_delay = runner_b - delta_b;
    if (i != batches) {
      pids.push(ns.exec(program, host, weaken_threads_hack, weaken_arg, target, batch_arg, batch_time, delay_arg, actual_delay));
    }
    
    actual_delay =   weak_delay - delta_b + runner_b;
    pids.push(ns.exec(program, host, weaken_threads_grow, weaken_arg, target, batch_arg, batch_time, delay_arg, actual_delay));
    //log_statement("INFO Started weak program for mitigating grow with %.2f delay", actual_delay);

    actual_delay =  grow_delay - delta_b + runner_b;
    pids.push(ns.exec(program, host, grow_threads, grow_arg, target, batch_arg, batch_time, delay_arg, actual_delay, interval_arg, grow_interval));
    //log_statement("INFO Started grow program with %.2f delay", actual_delay);

    actual_delay =  hack_delay - delta_b + runner_b;
    if (i != batches){
      pids.push(ns.exec(program, host, hack_threads, hack_arg, target, batch_arg, batch_time, delay_arg, actual_delay, interval_arg, hack_interval));
    }
    //log_statement("INFO Started hack program with %.2f delay", actual_delay);

    //log_statement("INFO Timings: batch=%.2f, weaken=%.2f, grow_time=%.2f, hack_time=%.2f", batch_time, weaken_time, grow_time, hack_time);
    
    //ns.printf("Sleeping for %d milliseconds", actual_delay);
    await ns.sleep(50);
    //booper_e = Date.now();
    runner_b += batch_delay
    //booper_d = booper_e - booper;
    ns.printf("INFO BATCH_DELAY=%d, RUNNER=%d, START=%d, NOW=%d, DELTA=%d", batch_delay, runner_b, start, now, delta_b);
  }

  // pids.push(ns.exec(program, host, weaken_threads_hack, weaken_arg, target, batch_arg, batch_time))
  // pids.push(ns.exec(program, host, grow_threads, grow_arg, target, batch_arg, batch_time, delay_arg, actual_delay, interval_arg, grow_interval))
  // pids.push(ns.exec(program, host, weaken_threads_grow, weaken_arg, target, batch_arg, batch_time, delay_arg, actual_delay))
  const now = Date.now();
  let delta = now - start;
  await ns.sleep(runner_b - delta);

  let cnt = 0;
  let runner_m = Date.now();
  let delta_m = 0;
  let end_m = 0;
  while (is_ready(ns, target)) {
    await ns.sleep(batch_time - delta_m);
    cnt++;
    ns.printf("INFO Target '%s' is healthy (%d iter)", target, cnt);
    end_m = Date.now();
    runner_m += batch_time;
    delta_m = end_m - runner_m;
  }

  //log_statement("WARN Batch runner terminating!!! Target '%s' has become unstable after %d iterations", target, cnt);
  if (!quiet) {
    ns.toast(`Batch runner terminating!!! Target '${target}' has become unstable after ${cnt} iterations`, "error", null);
  }
  pids.forEach((val) => ns.kill(val));
}


function calc_weaken_threads(ns: NS, desired_weaken: number, cores: number): number {
  let p = ns.weakenAnalyze(1, cores);
  let threads = (desired_weaken / p);

  return Math.ceil(threads * 1.5) + 2; // Just add more weaken threads
}

function is_ready(ns: NS, target: string) : boolean {
  const target_serv = ns.getServer(target);
  return target_serv.moneyMax == target_serv.moneyAvailable && target_serv.hackDifficulty == target_serv.minDifficulty
}
