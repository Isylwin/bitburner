import type { NS } from "@ns"

import { format_money } from 'utils/format'

/** @param {NS} ns */
export async function main(ns: NS) {
  const target = ns.args[0] as string;
  ns.disableLog("ALL");

  while(true) {
    const money = format_money(ns, ns.getServerMoneyAvailable(target), 2);
    const max_money = format_money(ns, ns.getServerMaxMoney(target), 2);
    const sec_lvl = ns.formatNumber(ns.getServerSecurityLevel(target), 2);
    const min_sec_lvl = ns.getServerMinSecurityLevel(target);

    const mess = ns.vsprintf("'%s': %s/%s CASH | %d/%d SEC", [target, money, max_money, sec_lvl, min_sec_lvl]);
    ns.toast(mess, "info", 4000);
    ns.print(mess);

    await ns.asleep(15000);
  }
}