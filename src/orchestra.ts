import type { NS, Server } from "@ns"

import { crawl_all } from 'utils/crawler'
import { crack_all } from 'utils/port'
import { format_money } from 'utils/format'
import { Target, find_targets } from 'check'
import { HGW_RAM } from 'utils/hgw'

const home = 'home';
const home_reserved_ram = 64;

const program = 'utils/hgw.ts'
const program_ram = HGW_RAM

const weaken_arg = 'weaken'
const grow_arg = 'grow'
const hack_arg = 'hack'
const once_arg = '-o'
const delay_arg = '-d'

const weaken_ram_threshold = 256;
const grow_ram_threshold = 256;
const batch_ram_threshold = 2048;

export async function main(ns: NS) {
  ns.disableLog('ALL');
  const options = ns.flags([
    ['ready', false]
  ])

  const all_servers = crawl_all(ns, home);
  crack_all(ns, home);

  const targets = find_targets(ns);

  // Hosts should only take free ram not used by orchestra into account
  const hosts = all_servers
    .map((val) => ns.getServer(val))
    .filter((val) => val.hasAdminRights);

  const weaken_hosts = hosts.filter((val) => val.maxRam >= weaken_ram_threshold);
  const grow_hosts = hosts.filter((val) => val.maxRam >= grow_ram_threshold);
  const batch_hosts = hosts.filter((val) => val.maxRam >= batch_ram_threshold);

  // Copy program to every possible host
  hosts
    .filter((val) => val.hostname != home)
    .forEach((val) => ns.scp(program, val.hostname, home))

  if (options.ready) {
      targets
        .filter((val) => !needs_grow(val) && !needs_weaken(val))
        .reverse()
        .forEach((val) => ns.tprintf("INFO Ready: %-18s (%-8s | %-2d security)", val.name, format_money(ns, val.cur_money, 2), val.cur_sec))
    }

  while (true) {
    const targets = find_targets(ns);
    const concert_hall = build_hall(ns, hosts);

    //targets.filter((val) => is_being_targeted(val, concert_hall.weakens)).forEach((val) => ns.tprintf("INFO '%s' is already being targeted for weaken", val.name))
    prepare_weaken(ns, targets, weaken_hosts, concert_hall);

    //targets.filter((val) => is_being_targeted(val, concert_hall.grows)).forEach((val) => ns.tprintf("INFO '%s' is already being targeted for grow", val.name))
    prepare_grow(ns, targets, grow_hosts, concert_hall);

    asd(ns, targets, hosts, concert_hall);

    await ns.asleep(5000);
  }
}

function asd(ns: NS, targets: Target[], hosts: Server[], concert_hall: ConcertHall) {
  const real_targets = targets.slice(0,20).filter((val) => !needs_grow(val) && !needs_weaken(val)).slice(0,5)
  
  for (let i = 0; i < real_targets.length; ++i) {
    const target = real_targets[i];
    if(!is_being_targeted(target, concert_hall.batches)) {
      ns.tprintf("INFO Executing batch_runner on %s", target.name);
      ns.exec('batch_runner.ts', home, 1, target.name, '-l', 250, '-q')
    }
  }

}


function prepare_weaken(ns: NS, targets: Target[], hosts: Server[], concert_hall: ConcertHall) {
  const results = targets
    .filter((val) => needs_weaken(val) && !is_being_targeted(val, concert_hall.weakens) && !is_being_targeted(val, concert_hall.batches))
    .map((val) => weaken_target(ns, val, hosts));

  results
    .filter((val) => val.success)
    .forEach((val) => ns.tprintf("INFO started weaken at target '%s' on host '%s' -> t=(%d) | sec_amount=(%.2f) | eta=%s ", val.target.name, val.host.hostname, val.threads, val.amount, ns.tFormat(val.eta)))

  results
    .filter((val) => !val.success)
    .forEach((val) => ns.tprintf("ERROR no suitable host found for weakening '%s'", val.target.name));
}


function prepare_grow(ns: NS, targets: Target[], hosts: Server[], concert_hall: ConcertHall) {
  const results = targets
    .filter((val) => needs_grow(val) && !is_being_targeted(val, concert_hall.grows) && !needs_weaken(val) && !is_being_targeted(val, concert_hall.batches))
    .map((val) => grow_target(ns, val, hosts));

  results
    .filter((val) => val.success)
    .forEach((val) => ns.tprintf("INFO started grow at target '%s' on host '%s' -> t=(%d) | grow_amount=(%s) | eta=%s ", val.target.name, val.host.hostname, val.threads, format_money(ns, val.amount, 2), ns.tFormat(val.eta)))

  results
    .filter((val) => !val.success)
    .forEach((val) => ns.tprintf("ERROR no suitable host found for growing '%s'", val.target.name));
}

interface Symphony {
  method: string
  target: Target
  host: Server
  pid: number
  eta: number
  start_time_ms: number,
  end_time_ms: number,
  success: boolean
  threads: number
  amount: number
}

function create_symphony(method: string, target: Target, host: Server, pid: number, eta: number, start_time_ms: number, threads: number, amount: number) {
  const end_time_ms = start_time_ms + eta;
  const success = pid != 0;
  return { target, pid, eta, start_time_ms, end_time_ms, success, host, threads, amount, method }
}

function needs_weaken(target: Target): boolean {
  return target.cur_sec > target.min_sec
}

function weaken_target(ns: NS, target: Target, hosts: Server[]): Symphony {
  const target_name = target.name;
  const weaken_amount = target.cur_sec - target.min_sec;

  let weaken_pid = 0;
  let weaken_time_ms = 0;
  let weaken_threads = 0;
  let host = hosts[0];
  let start_time_ms = 0;
  let end_time_ms = 0;

  for (let i = 0; i < hosts.length; ++i) {
    host = hosts[i];
    const host_name = host.hostname;

    //ns.tprintf("INFO Trying '%s' as weaken host for '%s'", host_name, target_name);
    weaken_threads = calc_weaken_threads(ns, weaken_amount, host.cpuCores);
    //ns.tprintf("INFO weaken_threads=%d", weaken_threads);

    if (weaken_threads <= 0) {
      ns.tprintf("ERROR weaken threads should never be 0! '%s' - (%d / %d) sec", target.name, target.cur_sec, target.min_sec);
      break;
    }

    const free_ram = get_free_ram(ns, host_name);
    const req_ram = weaken_threads * HGW_RAM;
    if (free_ram < req_ram) {
      //ns.tprintf("INFO '%s' is not a suitable host: not enough RAM (%s free/%s req) ", host_name, ns.formatRam(free_ram), ns.formatRam(req_ram));
      continue;
    }

    weaken_time_ms = ns.getWeakenTime(target_name);
    start_time_ms = Date.now();
    end_time_ms = start_time_ms + weaken_time_ms;
    weaken_pid = ns.exec(program, host.hostname, weaken_threads, weaken_arg, target_name, end_time_ms, once_arg);
    break;
  }

  return create_symphony(weaken_arg, target, host, weaken_pid, weaken_time_ms, start_time_ms, weaken_threads, weaken_amount)
}

function calc_weaken_threads(ns: NS, desired_weaken: number, cores: number): number {
  let p = ns.weakenAnalyze(1, cores);
  let threads = (desired_weaken / p);
  //let actual_weaken = ns.weakenAnalyze(threads, cores);

  //ns.tprintf("INFO p=%.2f | threads=%d | actual_weaken=%.2f | desired_weaken=%.2f", p, threads, actual_weaken, desired_weaken);

  return Math.ceil(threads);
}

function needs_grow(target: Target): boolean {
  return target.cur_money < target.max_money
}

function grow_target(ns: NS, target: Target, hosts: Server[]): Symphony {
  const target_name = target.name;
  const grow_amount = target.max_money - target.cur_money;

  let grow_pid = 0;
  let grow_time_ms = 0;
  let grow_threads = 0;
  let host = hosts[0];
  let start_time_ms = 0;
  let end_time_ms = 0;

  for (let i = 0; i < hosts.length; ++i) {
    host = hosts[i];
    const host_name = host.hostname;

    grow_threads = calc_grow_threads(ns, target, host.cpuCores);
    const sec_grow = ns.growthAnalyzeSecurity(grow_threads, target_name, host.cpuCores);
    const weaken_threads = calc_weaken_threads(ns, sec_grow, host.cpuCores);

    if (grow_threads <= 0 || weaken_threads <= 0) {
      ns.tprintf("ERROR grow/weaken threads should never be 0! '%s' - grow_threads=%d, weaken_threads=%d, sec_grow=%.2f", target.name, grow_threads, weaken_threads, sec_grow);
      break;
    }

    const free_ram = get_free_ram(ns, host_name);
    const req_ram = (weaken_threads + grow_threads) * HGW_RAM;
    if (free_ram < req_ram) {
      //ns.tprintf("INFO '%s' is not a suitable host: not enough RAM (%s free/%s req) ", host_name, ns.formatRam(free_ram), ns.formatRam(req_ram));
      continue;
    }

    grow_time_ms = ns.getWeakenTime(target_name); // NOT REAL GROW TIME
    start_time_ms = Date.now();
    end_time_ms = start_time_ms + grow_time_ms;
    const weak_pid = ns.exec(program, host.hostname, weaken_threads, weaken_arg, target_name, end_time_ms, once_arg);
    grow_pid = ns.exec(program, host.hostname, grow_threads, grow_arg, target_name, end_time_ms, once_arg);
    if (weak_pid == 0) {
      ns.tprintf("ERROR weak_pid is 0 for some reason for '%s'", target_name);
    }
    break;
  }
  return create_symphony(grow_arg, target, host, grow_pid, grow_time_ms, start_time_ms, grow_threads, grow_amount)
}

function calc_grow_threads(ns: NS, target: Target, cores: number): number {
  let threads = 1;
  let mult = target.max_money / (target.cur_money + threads);

  for (let i = 0; i < 10; ++i) {
    threads = ns.growthAnalyze(target.name, mult, cores);
    mult = target.max_money / (target.cur_money + threads);
  }

  return Math.ceil(threads);
}

function get_free_ram(ns: NS, serv: string): number {
  let free_ram = ns.getServerMaxRam(serv) - ns.getServerUsedRam(serv);
  if (serv == home) {
    free_ram = Math.max(free_ram - home_reserved_ram, 0);
  }
  return free_ram;
}

function is_being_targeted(target: Target, concerts: Concert[]): boolean {
  const result = concerts.filter((val) => val.target == target.name);
  return result.length > 0;
}

interface Concert {
  host: string
  target: string
  pid: number
}

interface ConcertHall {
  weakens: Concert[]
  grows: Concert[]
  batches: Concert[]
}

function build_hall(ns: NS, hosts: Server[]): ConcertHall {
  let weakens: Concert[] = []
  let grows: Concert[] = []
  let batches: Concert[] = []

  for (let i = 0; i < hosts.length; ++i) {
    const host = hosts[i];
    const hostname = host.hostname;

    const ps_info = ns.ps(hostname).filter((val) => val.filename == program || val.filename == 'batch_runner.ts');
    for (let j = 0; j < ps_info.length; ++j) {
      const proc = ps_info[j];
      const target = proc.args[1] as string;
      const concert = { 'host': hostname, target, 'pid': proc.pid }

      if (proc.args.includes(weaken_arg) && proc.args.includes(once_arg)) {
        weakens.push(concert)
      } else if (proc.args.includes(grow_arg) && proc.args.includes(once_arg)) {
        grows.push(concert)
      } else if (proc.filename == 'batch_runner.ts') {
        batches.push({ 'host': hostname, 'target': proc.args[0] as string, 'pid': proc.pid })
      }
    }
  }

  return { weakens, grows, batches }
}
