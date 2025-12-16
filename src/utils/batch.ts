import type { NS } from "@ns"

import { get_free_ram, calc_weaken_threads } from 'utils/general'
import { HGW_RAM } from 'utils/hgw'

const STEAL_PERCENT = 0.75;
const GROW_STEAL_SMUDGE = 0.07;
const BUFFER = 100;
const WEAKEN_BUFFER_SMUDGE = 10;

export interface BatchAnalysis {
  hack_threads: number
  grow_threads: number
  weaken_threads_hack: number
  weaken_threads_grow: number

  grow_mult: number

  ram_cost_batch: number

  weaken_time: number
  hack_time: number
  grow_time: number
  batch_time: number

  hack_delay: number
  grow_delay: number
  weak_delay: number
  batch_delay: number

  hack_interval: number
  grow_interval: number

  batch_ram_space: number
  batch_delay_space: number
}

export interface BatchAnalysisParameters {
  target: string

  host_cores: number
  host_free_ram: number

  program_ram: number

  steal_percent: number
  grow_steal_smudge: number

  buffer: number

  weaken_buffer_smudge: number
}

export interface BatchRunUnit {
  program: string
  host: string
  threads: number
  delay: number
  interval: number
  

}

export async function main(ns: NS) {

}

export function create_batch_params(
  ns: NS,
  host: string,
  target: string,
  program_ram: number = HGW_RAM,
  steal_percent: number = STEAL_PERCENT,
  grow_steal_smudge: number = GROW_STEAL_SMUDGE,
  buffer: number = BUFFER,
  weaken_buffer_smudge: number = WEAKEN_BUFFER_SMUDGE
): BatchAnalysisParameters {
  const host_cores = ns.getServer(host).cpuCores;
  const host_free_ram = get_free_ram(ns, host);

  return {
    target,
    host_cores,
    host_free_ram,
    program_ram,
    steal_percent,
    grow_steal_smudge,
    buffer,
    weaken_buffer_smudge
  }
}

export function batch_analysis(ns: NS, parameters: BatchAnalysisParameters): BatchAnalysis {

}