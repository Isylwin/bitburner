import type { NS } from "@ns"

export function autocomplete(data: any, args: any[]) {
  return [...data.servers];
}

function findPath(ns: NS, target: string, serverName: string, serverList: string[], ignore: string[], isFound: boolean) : [string[], boolean] {
	ignore.push(serverName);
	let scanResults = ns.scan(serverName);
	for (let server of scanResults) {
		if (ignore.includes(server)) {
			continue;
		}
		if (server === target) {
			serverList.push(server);
			return [serverList, true];
		}
		serverList.push(server);
		[serverList, isFound] = findPath(ns, target, server, serverList, ignore, isFound);
		if (isFound) {
			return [serverList, isFound];
		}
		serverList.pop();
	}
	return [serverList, false];
}


/** @param {NS} ns **/
export async function main(ns: NS) {
	let startServer = ns.getHostname();
	let target = ns.args[0] as string;
	if (target === undefined) {
		ns.alert('Please provide target server');
		return;
	}
	let [results, isFound] = findPath(ns, target, startServer, [], [], false);
	if (!isFound) {
		ns.alert('Server not found!');
	} else {
		ns.tprint(results.join(' --> '));
	}
}
