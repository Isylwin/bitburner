import type { NS } from "@ns"

import { crawl_all } from 'utils/crawler'

export async function main(ns: NS) {
  let result = crack_all(ns, ns.getHostname());
  result.forEach((x) => ns.tprintf("Cracked: %s", x))
}

export function get_max_port_crack(ns: NS): number {
  const files = ["BruteSSH.exe", "FTPCrack.exe", "relaySMTP.exe", "HTTPworm.exe", "SQLInject.exe"]
  let port_max = 0;
  for (const x of files) {
    if (ns.fileExists(x)) {
      port_max++;
    } else {
      break;
    }
  }
  return port_max;
}

export function crack_serv(ns: NS, serv: string) {
  const ports = ns.getServerNumPortsRequired(serv);
  const port_max = get_max_port_crack(ns);

  ns.printf("INFO - Maximum nr of ports that can be opened: %d", port_max);

  if (ports > port_max) {
    ns.printf("WARN - '%s' cannot be cracked %d/%d port opening capability", serv, port_max, ports);
    return false
  }

  if (ports >= 1 && port_max >= 1) {
    ns.brutessh(serv);
  }
  if (ports >= 2 && port_max >= 2) {
    ns.ftpcrack(serv);
  }
  if (ports >= 3 && port_max >= 3) {
    ns.relaysmtp(serv)
  }
  if (ports >= 4 && port_max >= 4) {
    ns.httpworm(serv)
  }
  if (ports >= 5 && port_max >= 5) {
    ns.sqlinject(serv)
  }

  ns.nuke(serv);
  return true
}

export function crack_all(ns: NS, start: string): string[] {
  let result = [];
  let servers = crawl_all(ns, start);

  for (let i = 0; i < servers.length; ++i) {
    const x = servers[i];
    if (!ns.hasRootAccess(x) && crack_serv(ns, x)) {
      result.push(x);
    }
  }

  return result;
}
