# ADR-0002 — Build the delivery pipeline before any feature

**Status:** Accepted · 2026-12-03

## Context
The tempting order is to build something worth deploying and then work out how to
deploy it. That defers every infrastructure unknown to the moment there is also
application risk in play, and the two failures become hard to tell apart.

## Decision
Step 1 is a service with a health endpoint and nothing else. Step 2 is the entire
pipeline — chart, Argo CD Application, image build, tag write-back, probes,
graceful shutdown — proven by pushing a commit and reading the build SHA back off
`/health`. Features start at step 3.

## Consequences
- The first deploy is the boring one. Every later step lands through a mechanism
  already watched working, so a failure after step 2 is an application failure.
- `/health` must report the build it was compiled from, injected at build time.
  Without it, "the pipeline worked" is an inference from a green check.
- Configuration should have no required variables early on, so each step stays
  independently deployable and a half-finished feature cannot stop the pod booting.
  This becomes less important once the shape is settled.
- Step 2 is the least satisfying work in the project and produces nothing visible.
  That is the cost, and it is paid once.
