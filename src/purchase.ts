import type { NS } from "@ns"

import { format_money } from 'utils/format'

export function autocomplete(data: any, args: any[]) {
  return [...data.servers];
}

export async function main(ns: NS) {
  ns.disableLog("ALL");

  let ram = 256;
  if (ns.args.length > 0) {
    ram = ns.args[0] as number;
  }

  if (Math.log2(ram) % 1 !== 0) {
    ns.tprintf('%s is not a valid RAM amount for purchasing', ns.formatRam(ram));
    ns.exit();
  }

  if (ns.args.length > 1) {
    const serv = ns.args[1] as string;
    buy_single(ns, ram, serv);
    ns.exit() 
  }

  let mess = ns.vsprintf("Purchasing servers with %s RAM", [ns.formatRam(ram)]);
  ns.tprint(mess)
  ns.print(mess)

  let i = ns.getPurchasedServers().length;

  // Continuously try to purchase servers until we've reached the maximum
  // amount of servers
  while (i < ns.getPurchasedServerLimit()) {
    // Check if we have enough money to purchase a server
    const cost = ns.getPurchasedServerCost(ram);
    if (ns.getServerMoneyAvailable("home") > cost) {
      const hostname = ns.purchaseServer("pserv-" + i, ram);
      mess = ns.vsprintf("Purchased server: '%s' with %s RAM for %s", [hostname, ns.formatRam(ram), format_money(ns, cost)]);
      ns.print(mess);

      ++i;
    } else {
      //Make the script wait for a second before looping again.
      //Removing this line will cause an infinite loop and crash the game.
      await ns.asleep(1000);
    }
  }

  mess = ns.vsprintf("Upgrading servers to %s RAM", [ns.formatRam(ram)]);
  ns.tprint(mess)
  ns.print(mess)

  const bought_servers = ns.getPurchasedServers().filter((val) => ns.getServerMaxRam(val) < ram);

  for (let i = 0; i < bought_servers.length; ++i) {
    const serv = bought_servers[i];
    let guard = true;
    const cost = ns.getPurchasedServerUpgradeCost(serv, ram);
    while (guard) {
      if (ns.getServerMoneyAvailable("home") > ns.getPurchasedServerUpgradeCost(serv, ram)) {
        ns.upgradePurchasedServer(serv, ram);

        mess = ns.vsprintf("Upgraded server: '%s' to %s RAM for %s", [serv, ns.formatRam(ram), format_money(ns, cost)]);
        ns.print(mess);
        guard = false;
      } else {
        await ns.asleep(1000);
      }
    }
  }

  mess = ns.vsprintf("Finished purchasing/upgrading servers to %s RAM", [ns.formatRam(ram)]);
  ns.tprint(mess)
  ns.print(mess)
}

function buy_single(ns: NS, ram: number, server_name: string) {
  const servers = ns.getPurchasedServers().filter((val) => val == server_name);
  let success = false;
  
  if (servers.length > 0) {
    const serv = servers[0];
    success = ns.upgradePurchasedServer(serv, ram)
  } else {
    success = ns.purchaseServer(server_name, ram) != '';
  }

  let mess = ns.vsprintf("ERROR Could not purchase/upgrade server '%s' to %s RAM", [server_name, ns.formatRam(ram)]);
  if (success) {
    mess = ns.vsprintf("Finished purchasing/upgrading server '%s' to %s RAM", [server_name, ns.formatRam(ram)]);
  } 

  ns.tprint(mess)
  ns.print(mess)  
}
