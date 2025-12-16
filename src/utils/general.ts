import type { NS } from "@ns"


const home = 'home';
const home_reserved_ram = 64;

export async function main(ns: NS) {

}

export function calc_weaken_threads(ns: NS, desired_weaken: number, cores: number): number {
  let p = ns.weakenAnalyze(1, cores);
  let threads = (desired_weaken / p);

  return Math.ceil(threads);
}

export function get_free_ram(ns: NS, serv: string): number {
  let free_ram = ns.getServerMaxRam(serv) - ns.getServerUsedRam(serv);
  if (serv == home) {
    free_ram = Math.max(free_ram - home_reserved_ram, 0);
  }
  return free_ram;
}