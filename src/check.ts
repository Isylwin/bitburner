import type { NS } from "@ns"

import { crawl_all } from 'utils/crawler'
import { get_max_port_crack } from 'utils/port'
import { format_money } from 'utils/format'

export interface Target {
  name: string,
  cur_money: number,
  max_money: number,
  cur_sec: number,
  min_sec: number,
  hack_steal: number,
}

/** @param {NS} ns */
export async function main(ns: NS) {
  ns.disableLog('ALL');

  const result = find_targets(ns);

  for (let i = 0; i < result.length; ++i) {
    const serv = result[i];
    const _args = [serv.name, format_money(ns, serv.cur_money), format_money(ns, serv.max_money), serv.cur_sec, serv.min_sec, ns.formatPercent(serv.hack_steal)];
    const mess = ns.vsprintf("INFO - '%s': %s/%s | %.2f/%d SEC | %s", _args);
    ns.tprint(mess);
    ns.print(mess);
  }
}

export function find_targets(ns: NS) : Target[] {
  const max_port_crack = get_max_port_crack(ns);
  const hacking_lvl = ns.getHackingLevel();

  let servers = crawl_all(ns, ns.getHostname());
  servers = servers
    .filter((val) => ns.hasRootAccess(val) || max_port_crack >= ns.getServerNumPortsRequired(val))
    .filter((val) => (hacking_lvl / 2) >= ns.getServerRequiredHackingLevel(val))
    .filter((val) => ns.getServerMaxMoney(val) > 0);

  let result: Target[] = []
  for (let i = 0; i < servers.length; ++i) {
    const target = servers[i];
    const cur_money = ns.getServerMoneyAvailable(target);
    const max_money = ns.getServerMaxMoney(target);
    const cur_sec = ns.getServerSecurityLevel(target);
    const min_sec = ns.getServerMinSecurityLevel(target);
    const hack_steal = ns.hackAnalyze(target);

    result.push({ 'name': target, 'cur_money': cur_money, 'cur_sec': cur_sec, 'max_money': max_money, 'min_sec': min_sec, 'hack_steal': hack_steal });
  }

  result.sort((a, b) => b.max_money - a.max_money);
  return result;
}