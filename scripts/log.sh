#!/usr/bin/env bash
# Output helpers for doctor.sh: the only place the doctor writes to the
# terminal, so every message goes through one function (`say`).
# Sourced, never run directly.

say() { printf '%s\n' "$*"; }

ask_yes() {
  # ask_yes "question" -> 0 only when a person typed y or yes.
  if [[ ! -t 0 ]]; then
    say "  (not asking: no keyboard attached; run ./doctor.sh in a terminal to be asked)"
    return 1
  fi
  printf '%s [y/N] ' "$1"
  read -r answer || return 1
  case "$answer" in
    y | Y | yes | YES | Yes) return 0 ;;
    *) return 1 ;;
  esac
}
