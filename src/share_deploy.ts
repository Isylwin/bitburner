import type { NS } from "@ns"

import { crawl_all } from 'utils/crawler'
import { get_max_port_crack } from 'utils/port'
import { format_money } from 'utils/format'
import { kill_s } from 'utils/kill'

export async function main(ns: NS) {
  ns.disableLog('ALL');
  const options = ns.flags([
    ['nokill', false], // a default boolean means this flag is a boolean
  ]);

  const program = 'scripts/share.js';
  const own_name = ns.getScriptName();

  const servers = crawl_all(ns, 'home')
    .filter((val) => ns.hasRootAccess(val))
    .filter((val) => ns.getServerMaxRam(val) > 0 && ns.getServerMaxRam(val) < 1024);

  const ram_cost = ns.getScriptRam(program);
  let t_count = 0;
  let deployed = []

  for (let i = 0; i < servers.length; ++i) {
    const serv = servers[i];
    ns.scp(program, serv);

    if (!options.nokill) {
      kill_s(ns, serv, own_name);
    }

    const free_ram = ns.getServerMaxRam(serv) - ns.getServerUsedRam(serv);
    const threads = Math.floor(free_ram / ram_cost);

    if (threads > 0) {
      ns.exec(program, serv, threads);
      t_count += threads;
      deployed.push(serv);
    }
  }

  let mess = ns.vsprintf("INFO - Started %d threads for sharing RAM with faction", [t_count]);
  ns.print(mess);
  ns.tprint(mess);
  mess = ns.vsprintf("INFO - Deployed to: %s", [deployed]);
  ns.print(mess);
  ns.tprint(mess);
}
