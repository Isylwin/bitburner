import type { NS } from "@ns"

import { crawl_all } from 'utils/crawler'

export async function main(ns: NS) {
  let excludes = ns.args as string[];
  excludes.push(ns.getScriptName());
  const servers = crawl_all(ns, ns.getHostname());

  ns.tprintf("Excluding: %s", excludes);

  for (let i = 0; i < servers.length; ++i) {
    const serv = servers[i];
    kill_s(ns, serv, ...excludes);
  }
}

export function kill_s(ns: NS, serv: string, ...excludes: string[]) {
  const procs = ns.ps(serv);
  for (let i = 0; i< procs.length; ++i) {
    const proc = procs[i];
    if (!excludes.includes(proc.filename)) {
      ns.kill(proc.pid)
    }
  }
}