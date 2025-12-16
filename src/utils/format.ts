import type { NS } from "@ns"


export async function main(ns: NS) {

}

const indicators = ["k", "m", "b", "t"]; 

export function format_money(ns: NS, money_dollar: number, fractional_digits?: number | undefined) : string {
  const frac = fractional_digits ?? 2;
  let ind = '';
  let num = money_dollar;
  
  for (let i=0; i<indicators.length; ++i) {
    const x = indicators[i];
    const n = num / 1000;

    if (n > 1) {
      ind = x;
      num = n;
    } else {
      break;
    }
  }

  return ns.vsprintf("$%s%s", [ns.formatNumber(num, frac), ind]);
}