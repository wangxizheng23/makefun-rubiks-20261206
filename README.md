# Rubik's Cube Solver (make.fun 2026-12-06)

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/wangxizheng23/makefun-rubiks-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/wangxizheng23/makefun-rubiks-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206)

A self-contained, zero-dependency, deterministic 3x3x3 Rubik's Cube solver written in Node 22 erasable TypeScript ([main.ts](main.ts)).

## How It Solves

- **Cubie-level cube model**: 8 corners (`cp`, `co`) and 12 edges (`ep`, `eo`) with the 18 half-turn-metric moves (`U, R, F, D, L, B` with ` `, `2`, `'`).
- **Runtime pruning & move tables**: Built once at startup across all 10 cubes using D4h symmetry reduction for Phase 1 (`FlipSliceSym * Twist`, exact for depths 0..7 and partial at depth 8 due to the 1,000,000-node frontier cap / `>= 9`) and Phase 2 (`Slice * CP`, `Slice * URtoDF * Parity`).
- **Multi-view Two-Phase search**: Searches all 6 base orientations (3 axes `UD`, `RL`, `FB` via `S_URF3` conjugation x forward & inverse cube) plus 1-move and 2-move pre/post shifts around `G1`, tightening the best total solution length across passes.
- **Deterministic work budget**: Never reads the wall clock or timers; search stops strictly on a fixed per-cube transition-check budget (`44,000,000` checks), producing byte-for-byte identical outputs across runs.

## Run Locally

```bash
mkdir -p out && MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```
