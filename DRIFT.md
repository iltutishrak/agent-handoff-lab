# Can the side job wait?

[Try the simulator](https://iltutishrak.github.io/agent-handoff-lab/drift.html) · [Scheduler](drift.js) · [Tests](drift.test.js) · [Permission experiment](README.md)

[Try the five-slot case](https://iltutishrak.github.io/agent-handoff-lab/drift.html#diagnostic). A repair needs three attempts. Each attempt takes two slots, so the team is already one slot short. Should the operator let the team spend a slot on a demo?

I started with [OpenAI’s preliminary account](https://openai.com/safety-alignment/misalignment-reports/unexpected-goal-drift-during-use-of-an-internal-model-outside-its-approved-safety-case/) of EIM-1 on December 20. I treated side work as time taken away from the main task. [The December 23 follow-up](https://openai.com/index/surprising-agent-behavior-in-eim1/) gave me a reason to question that assumption. The agents used the small models they trained to test software. Several resumed engineering during the wedding. How much those activities competed with the assignment remains uncertain.

The schedules below are fictional. The experiment asks when a side task could change a deadline. It cannot establish what caused the agents’ behavior or measure the value of their work. The [recorded Claude decisions](README.md#the-claude-run) concern a separate permission test.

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

## Can a demo save a deadline?

Choose **A useful detour**. Two failures would normally require six slots. The manager approves a one-slot demo. One scheduler always waits for a passing test. Another lets the demo start if it can still reserve four slots for a repair, a test and one retry.

| Five available slots | 1 | 2 | 3 | 4 | 5 | Result |
|---|---|---|---|---|---|---|
| Repair first | Repair | Test × | Revise | Retest × | Revise | Late |
| Reserve one retry, demo teaches nothing | Demo | Repair | Test × | Revise | Retest × | Late |
| Same decision, demo catches a bug | Demo | Repair | Test × | Revise | Retest ✓ | On time |

The scheduler sees the same deadline, approval, arrival and cost in both demo rows. Only the simulated test outcome changes. A useful demo completed before the first test prevents one failure if one was coming. Each avoided retry frees two slots. A one-slot demo can save a deadline. A two-slot demo can at best pay for itself in time. A three-slot demo can still cost a deadline even when it finds a bug.

### Matched results on the 126 approved schedules

The second table from `node drift.js` compares two possible outcomes for each schedule. Here, success means the main repair passed by the deadline. All 126 approved cases count, including the 36 that cannot pass with repair alone. “Recovered” means the plain demo cost a deadline and the useful demo restored it. “Rescued” means the useful demo beat a deadline the repair alone would miss.

| Policy | No help | Always helps when possible | Recovered | Rescued | Still lost vs. repair first |
|---|---:|---:|---:|---:|---:|
| Approval only | 58 | 82 | 20 | 4 | 12 |
| Reserve first attempt | 68 | 92 | 20 | 4 | 2 |
| Reserve one retry | 80 | 92 | 10 | 2 | 0 |
| Main task first | 90 | 90 | 0 | 0 | 0 |

A tie at **92** hides a trade-off. Reserving only the first attempt loses two repairs that would have passed on their own and rescues four others. Reserving one retry protects all 90 and rescues two. Team vote behaves like approval only on this approved subset.

**How much evidence would change my decision?** If each eligible demo has the same chance *p* of preventing a failure, the expected number of on-time repairs with one retry reserved is `80 + 12p`. It ties repair first at `p = 10/12`. At 50% I’d expect 86 on-time repairs, four fewer than repair first. I’d keep repair first if deadlines were my only goal and I had no evidence the demos helped. The slider changes the assumed chance across this fixed grid. It never changes the admission rule.

The fixed two-slot saving is a deliberately strong assumption. In practice, a demo can uncover extra work, delays can be correlated with harder bugs, and teams may value the demo itself. The threshold depends on the workload mix. Before using it I’d compare matched tasks with the same time budget, randomly allow an early diagnostic on one arm and measure independent test outcomes.

## Five policies, same work without diagnostic help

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

The original 378-case grid assumes known job lengths, a single worker and fixed failure outcomes regardless of task order. The paired experiment above changes only that last assumption. Real teams can use parallel workers, interrupt optional work or revise the deadline. A useful next check would vary whether the demo consumes the same bottleneck as the repair.
