import type { NS } from "@ns"

import { crawl } from 'utils/crawler'
import { get_max_port_crack, crack_serv } from 'utils/port'

export function autocomplete(data: any, args: any[]) {
  return [...data.servers];
}

/** @param {NS} ns */
export async function main(ns: NS) {
  const target = ns.args[0] as string;
  const options = ns.flags([
    ['mode', 'normal'], //  a default string means this flag is a string
    ['nokill', false], // a default boolean means this flag is a boolean
    ['v', false], // short form
  ]);

  ns.disableLog('ALL');
  if (options.v == true) {
    ns.enableLog('ALL');
  }

  if (!ns.hasRootAccess(target) && !crack_serv(ns, target)) {
    ns.tprintf("'%s' cannot be cracked - not a valid target!", target);
    ns.exit()
  }

  const should_kill = !options.nokill;
  const home_reserved_ram_gb = 16;

  let part_hack = 1;
  let part_grow = 13;
  let part_weak = 3;

  if (options.mode == 'weak') {
    part_hack = 0;
    part_grow = 1;
    part_weak = 50;
  } else if (options.mode == 'grow') {
    part_hack = 0;
    part_grow = 50;
    part_weak = 12;
  }

  ns.tprintf("Running in mode: %s", options.mode);

  const hack_program = 'scripts/hack.js';
  const grow_program = 'scripts/grow.js';
  const weak_program = 'scripts/weaken.js';

  const ram_cost_hack = ns.getScriptRam(hack_program);
  const ram_cost_grow = ns.getScriptRam(grow_program);
  const ram_cost_weak = ns.getScriptRam(weak_program);

  let servers = crawl(ns, 'home', 15);
  const max_port_crack = get_max_port_crack(ns);

  servers = servers
    .filter((val) => ns.hasRootAccess(val) || max_port_crack >= ns.getServerNumPortsRequired(val))
    .filter((val) => ns.getServerMaxRam(val) > 0);

  if (!should_kill) {
    servers = servers.filter((val) => (ns.getServerMaxRam(val) - ns.getServerUsedRam(val)) > ram_cost_weak)
  }

  let req_hack = 0;
  let req_grow = 0;

  let total_hack_threads = 0;
  let total_grow_threads = 0;
  let total_weak_threads = 0;

  for (let i = 0; i < servers.length; ++i) {
    const serv = servers[i];
    ns.printf("INFO - trying to deploy scripts to '%s'", serv);

    if (!ns.serverExists(serv)) {
      ns.printf("WARN - server '%s' does not exist!", serv);
      ns.tprintf("WARN - server '%s' does not exist!", serv);
      continue;
    }

    if (ns.hasRootAccess(serv) == false) {
      ns.printf("INFO - No admin rights yet for '%s' - cracking server", serv);
      if (crack_serv(ns, serv) == false) {
        ns.printf("WARN - skipping '%s' as no admin rights can acquired", serv);
        ns.tprintf("WARN - skipping '%s' as no admin rights can acquired", serv);
        continue;
      }
    }

    ns.scp(hack_program, serv);
    ns.scp(grow_program, serv);
    ns.scp(weak_program, serv);

    if (should_kill) {
      ns.scriptKill(hack_program, serv);
      ns.scriptKill(grow_program, serv);
      ns.scriptKill(weak_program, serv);
    }

    let ram = ns.getServerMaxRam(serv) - ns.getServerUsedRam(serv);

    if (serv == 'home') {
      ram = Math.max(ram - home_reserved_ram_gb, 0);
    }

    const ram_cost_full_deploy = ram_cost_hack * part_hack + ram_cost_grow * part_grow + ram_cost_weak * part_weak;
    const ram_cost_remaining = ram_cost_hack * req_hack + ram_cost_grow * req_grow;
    const full_deploys = Math.floor((ram - ram_cost_remaining) / ram_cost_full_deploy);

    let program = weak_program;
    let threads = 2;
    let thread_ram_usage = ram_cost_grow;
    let free_ram = ram;
    ns.printf("INFO - Usable RAM on '%s' : '%s'", serv, ns.formatRam(free_ram, 2));

    // grow and weaken are slightly more expensive
    while (free_ram > ram_cost_grow) {

      if (req_grow >= 1) {
        let capacity = Math.floor(free_ram / ram_cost_grow);
        let n = Math.min(Math.floor(req_grow), capacity);
        req_grow = req_grow - n;

        total_grow_threads = total_grow_threads + n;
        threads = n;
        program = grow_program;
        thread_ram_usage = ram_cost_grow;
      } else if (req_hack >= 1) {
        let capacity = Math.floor(free_ram / ram_cost_hack);
        let n = Math.min(Math.floor(req_hack), capacity);
        req_hack = req_hack - n;

        total_hack_threads = total_hack_threads + n;
        threads = n;
        program = hack_program;
        thread_ram_usage = ram_cost_hack;
      } else {
        let capacity = Math.floor(free_ram / ram_cost_weak);
        let h = Math.max(part_weak, full_deploys * part_weak);
        let n = Math.min(h, capacity);
        req_grow = req_grow + ((n * part_grow) / part_weak);
        req_hack = req_hack + ((n * part_hack) / part_weak);
        total_weak_threads = total_weak_threads + n

        threads = n;
        program = weak_program;
        thread_ram_usage = ram_cost_weak;
      }

      ns.printf("INFO - starting '%s' with '%d' threads on server '%s' targeting '%s'", program, threads, serv, target);
      ns.exec(program, serv, threads, target);
      free_ram = free_ram - (threads * thread_ram_usage);
      await ns.asleep(20);
      ns.printf("INFO - Usable RAM remaining on '%s' : '%s'", serv, ns.formatRam(free_ram, 2));
    }
  }
  ns.printf("INFO - still req: %d HACK | %d GROW", req_hack, req_grow);
  ns.printf("INFO - started: %d HACK | %d GROW | %d WEAK", total_hack_threads, total_grow_threads, total_weak_threads);

  if (should_kill) {
    ns.scriptKill('monitor.ts', 'home');
  } else {
    ns.kill('monitor.ts', 'home', target);
  }
  ns.exec('monitor.ts', 'home', undefined, target);

  ns.tprintf("Deployed: %d HACK | %d GROW | %d WEAK to all servers", total_hack_threads, total_grow_threads, total_weak_threads);
  ns.printf("Deployed: %d HACK | %d GROW | %d WEAK to all servers", total_hack_threads, total_grow_threads, total_weak_threads);
}
