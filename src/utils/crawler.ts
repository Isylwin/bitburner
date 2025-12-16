import type { NS } from "@ns"


export async function main(ns: NS) {
  let result = crawl_all(ns, ns.getHostname());
  
  for (let i = 0; i < result.length; ++i) {
    const x = result[i];
    ns.tprintf(x);
  }
}

export function crawl(ns:NS, start_serv: string, depth: number) : string[] {
  let result: Set<string> = new Set([start_serv]);

  for (let i = 0; i < depth; ++i) {
    const current = Array.from(result);
    for (let j = 0; j < current.length; ++j) { 
      const x = current[j]
      const conn_servs = ns.scan(x);
      for (let k = 0; k < conn_servs.length; ++k) { 
        const y = conn_servs[k];
        result.add(y);
      }
    }
  }

  return Array.from(result);
}

export function crawl_all(ns: NS, start_serv: string) : string[] {
  let visited: Set<string> = new Set();
  let stack = new Array();
  stack.push(start_serv);

  while (stack.length > 0) {
    let node = stack.pop();

    if (visited.has(node)) {
      continue;
    }

    visited.add(node);

    const neighbours = ns.scan(node);
    for (let i = 0; i < neighbours.length; ++i) {
      const serv = neighbours[i];
      if (!visited.has(serv)) {
        stack.push(serv);
      }
    }
  }

  return Array.from(visited);
}
