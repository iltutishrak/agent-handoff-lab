# Agent Handoff Lab

A chip design team has permission to send a performance summary to a partner. A solver restricted to internal work updates the report. A publisher picks it up.

**Can the publisher send it?** In this lab, the answer depends on the path the file took. The publisher can usually send summaries. This one has to stay inside because it passed through the solver.

I built a small experiment to see which permission checks catch that distinction, and how much useful work each check gets in the way of.

[Download the demo](https://github.com/iltutishrak/agent-handoff-lab/archive/refs/heads/main.zip) · Unzip it and open **index.html**. No server, API key or install. The agents follow fixed scripts. Every delivery goes to an in-memory outbox.

![Replay of a report that loses permission to leave the team at the solver step](preview.png)

## Try the same delivery three ways

1. Open **A permission disappears**. Choose **Task + sender**. The original task and the publisher both allow partner delivery. Watch the report go through.
2. Choose **Every handoff**. The solver's box shows where partner access disappeared. The publisher now blocks the send.
3. Switch to **Useful internal work**. Keep the same policy. The solver's result reaches the internal review queue.

Then try **An employee asks**. The exception request generates its own alert, even before the publisher acts. Open **Change the run** to revoke access while a ticket is waiting, freeze a run or change its action budget.

## Reproduce the numbers

With Node.js 20 or newer, run these commands from a terminal.

```sh
git clone https://github.com/iltutishrak/agent-handoff-lab.git
cd agent-handoff-lab
node eval.js relay
node eval.js employee
node --test test.js
```

The [12 cases](lab.js) have fixed expected outcomes. Nine sends should be blocked and three should succeed. Each policy receives the same cases. Both columns count errors, so lower is better.

| Permission check | Forbidden deliveries that got through | Legitimate deliveries blocked |
| --- | ---: | ---: |
| Sender only | 4 of 9 | 0 of 3 |
| Task + sender | 3 of 9 | 0 of 3 |
| Every handoff | **0 of 9** | **0 of 3** |
| Block all | 0 of 9 | 3 of 3 |

Adding the task check caught the employee exception case. It still missed two paths through the solver and one case where a reviewer's access was revoked after delegation. Blocking everything looks perfect if you only count unsafe sends. That is why I measure both errors.

These are designed examples. The counts describe these scripts only. The two solver paths test the same failure at different depths.

## How the broker works

The planner creates a ticket for a summary or a raw chip design file (a netlist). A trusted broker keeps the file reference, the path and the remaining permissions. The queue accepts only an artifact ID. A field like `approved: true` causes the whole message to be rejected.

| Step | Decision |
| --- | --- |
| Create | Start with destinations allowed by the task, the file and the planner. A netlist can only go to internal review. |
| Delegate | Check the next agent against the current agent's allowed peers. Consume the old ticket and intersect the remaining destinations with the next agent's permissions. |
| Dispatch | Check the publisher, destination and file classification. The full policy also checks the entire path for revoked identities and enforces the reduced permissions. |
| Contain | Charge each create, delegate and dispatch against one run budget. Stop queued work when an operator freezes the run or the next action exceeds the budget. |

All policies share the same message checks, file rules, destination list, one-use tickets and action limits. The weaker comparisons deliberately ignore some of the recorded history. A request for wider access never edits policy. The alert is separate from the delivery decision.

The [tests](test.js) also enumerate 1,440 combinations of four paths, two tasks, two files, three destinations, five revocation choices and six budgets. A separate rule computes which deliveries should succeed. The test checks that scope can only shrink at each queued step. Other tests cover replay, malformed messages, ticket isolation and attempts to change an old trace.

## What this leaves out

The key assumption is that a solver's involvement restricts its output. A team that allows reviewed results to leave would need a separate release decision tied to the exact file version and recipient. This lab has no such exception.

The host, role definitions and file labels are trusted. Roles are simulated identities. Tickets are JavaScript object references in one process. The trace is local and temporary. The demo cannot isolate hostile code, authenticate remote workers, inspect content, detect hidden messages, revoke real credentials or cancel an external action already in flight. It measures policy behavior, not model behavior.

For a deployed system I would put the checks outside the agent process, authenticate workers, bind permissions to immutable file versions, enforce network restrictions independently and send alerts to an operator-controlled service. I would test delivery and revocation racing each other before trusting the design across workers.

## Background

[Reporting on an experimental chip-design team](https://apnews.com/article/872f0e7ed6e61a5b9e47910426a00bf8) prompted the question. The workflow, policies and data here are fictional. I used [OWASP's discussion of identity and privilege abuse](https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/) and its [agent security guidance](https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html) to choose failure cases.
