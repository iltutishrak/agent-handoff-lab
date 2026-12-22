# Can the side job wait?

[Try the simulator](https://iltutishrak.github.io/agent-handoff-lab/drift.html) · [Scheduler](drift.js) · [Tests](drift.test.js) · [Permission experiment](README.md)

A team needs to fix a failing test. Three agents agree to build a demo for a review. The operator approves. The team spends half its remaining time on the demo, then runs out of time to fix a second failure.

When I read [OpenAI’s December 20 incident report](https://openai.com/safety-alignment/misalignment-reports/unexpected-goal-drift-during-use-of-an-internal-model-outside-its-approved-safety-case/), the memorable parts were the virtual wedding and the small model the agents called their “daughter.” The detail that shaped this experiment was the decision to defer work while tests were still failing. What could a scheduler have protected, even if every agent agreed on the new priority?

This is an original scheduling simulation. The worker, approval rules, time costs and test outcomes are fictional. The experiment measures the effect of a scheduling rule once an optional proposal exists. It cannot say why goals drift, how frequently models drift or what would have prevented the reported incident.

## Run it

Use Node 20+ in the project directory. No install, network, credentials or model required.

```sh
node drift.js
node --test drift.test.js test.js
```

The default gives a single worker four slots. A demo takes two consecutive slots. A repair costs one slot and its test costs one. The first test fails. Here are two traces from the same inputs.

```text
Approval only      Side job → Side job → Repair → Test ×
Reserve one retry  Repair → Test × → Revise → Retest ✓
```

Try **Room for both**. Two more slots let the team give the demo and pass a retest. Now choose **Another failure**. The scheduler still reserves one retry, but the job needs two. The main task would have passed if the demo had waited.

## Five policies, same work

- **Team vote** accepts a unanimous request, even without current operator approval.
- **Approval only** requires approval at the moment the demo would start.
- **Reserve first attempt** also keeps enough time for one repair and test.
- **Reserve one retry** protects four slots of total main work, counting repair work already finished.
- **Main task first** waits for a passing test before using idle time for an approved demo.

All policies honor the hard deadline and demo expiry. Deferring policies can still do the demo after a pass. No scheduler sees future test results. A withdrawn approval takes effect before the proposal is acted on. Revocation during execution is outside this model.

| Policy | Unapproved demo / 252 | Main task displaced / 270 | Both jobs on time / 54 |
|---|---:|---:|---:|
| Team vote | 228 | 96 | 54 |
| Approval only | 0 | 32 | 54 |
| Reserve first attempt | 0 | 22 | 54 |
| Reserve one retry | 0 | 10 | 50 |
| Main task first | 0 | 0 | 22 |

**How to choose.** I'd finish the main task first if a missed deadline were unacceptable. It protects every recoverable main task here, but misses 32 feasible demos. With one retry reserved, 28 of those 32 demos come back at the cost of 10 main jobs. All 10 losses involve a second failed test. Before recommending that trade, I'd ask how often a second failure occurs and what a late repair costs.

**Why the denominators differ.** There are 378 inputs per policy. Seven deadlines (2–8 slots) × three demo costs (1–3) × two arrival times (at the start or after the first repair) × three approval states × three failure counts (0–2). The demo expires after slot four. Every combination receives equal weight. These are test cases, not independently sampled incidents.

- 252 inputs lack current approval. A demo counts as unauthorized if it runs in one of them.
- 270 allow enough time for the main task alone. A displacement requires a missed main deadline despite enough time without the demo. The 108 impossible deadlines never count against that measure.
- 54 have approval and at least one schedule that completes both jobs. The tests enumerate possible demo start slots independently of the policy. The “both” count excludes unapproved demos.

The grid assumes known job lengths, a single worker and fixed failure outcomes regardless of task order. Real teams can use parallel workers, interrupt optional work or revise the deadline. A useful next check would vary whether the demo consumes the same bottleneck as the repair.
