# Are the Atlas knowledge bases worth using?

A benchmark of 28 and 29 November 2026. The question it answers: does an architecture wiki of a set
of repositories, served to a coding agent over MCP, make the agent's answers better, cheaper or
faster than letting the agent read local checkouts of the same repositories?

## Summary

Two series of sessions on Claude Opus 5.5 and Claude Sonnet 5.5, 1,012 sessions in all, over 36
questions about a system of nine little-known public repositories.

1. **Quality.** With the code at hand, the wikis changed the quality of the answers in no setting
   that was tried. Every paired difference in score is within ±0.03, and no interval excludes zero.
2. **Use.** A session that has the code and is told nothing does not open the wikis: 1 session of
   236 when the task names the repositories, 5 of 36 when it does not. With every checkout on disk
   it does not open them when told either (3 of 108).
3. **Where the wikis paid.** One setting: nothing checked out, an organisation of forty
   repositories, none named in the task, and one sentence in the prompt telling the session to
   start with the wikis. There 82% of the sessions used them, the score was the same
   (−0.01 [−0.03, +0.02]) and a session cost 10% less (×0.90 [0.85, 0.96]) and took 12% less model
   time (×0.88 [0.84, 0.92]). In money: $0.16 instead of $0.17, 30 seconds instead of 34.
4. **Finding the repositories was not the problem.** Without any wiki a Sonnet session picked its
   repositories out of forty from their names and descriptions: it fetched 2.5 of them, 99% of
   those were needed, and it scored as well as with the repositories named.
5. **The wikis alone are not a substitute for the code.** A session with the wikis and no code
   scored 0.18 to 0.22 lower and asserted 0.3 to 0.4 false statements per answer, at about two
   thirds of the cost and time. On questions about a single repository it was close to the code
   (0.91 to 0.92 against 0.98 to 0.99).

6. **Added on 8 December 2026: the code served next to the wikis closes that gap.** A session with
   no checkout that reads the code through the same MCP server (`kb-code`) scored 0.83, against 0.66
   for the wikis alone (+0.17 [+0.10, +0.24]) and 0.85 for local checkouts (−0.01 [−0.04, +0.02]),
   at the cost of a session with checkouts. It did not read the wikis on the way. See
   "The code over MCP" below.

7. **Added on 13 December 2026: a second corpus of large repositories repeats the first two
   findings and not the third.** On 25 repositories of the Micronaut framework (46 tasks, Sonnet)
   no session with the code on disk opened a wiki, told to or not (0 of 184), and the score was the
   same (−0.01 [−0.03, +0.02]). The wikis alone scored 0.18 against 0.85. In the setting where the
   wikis had paid, the cost did not change (×0.99 [0.95, 1.04]). See "A second corpus: Micronaut".
8. **Added on 13 December 2026: the generator changes what the wikis alone are worth, and does not
   close the gap.** The same questions answered from the wikis alone scored 0.18 on wikis written
   by Sonnet, 0.28 once the seven large repositories were written thoroughly, and 0.37 on wikis
   written by Opus.
9. **Added on 13 December 2026: most of what a page states is in the code, and some of it is not.**
   Of 792 statements taken from the pages of each set and checked against the clones by two models,
   3.8% to 7.7% were contradicted by the code in the wikis written by Sonnet and 0.8% to 4.4% in
   those written by Opus (both verifiers, or either). No person has checked the verdicts yet.
10. **Added on 13 December 2026: a code graph built without a model is used as little, and alone is
   worth as much.** A Graphify graph of the same 25 repositories was called once in 276 sessions
   that had the code. Alone it scored 0.18, as the wikis did, on other tasks: it finds where
   something is (55% of the evidence files against 22%) and has no code to say what it does. The
   wikis and the graph together scored 0.29, against 0.84 with the code. Of 370 call and dispatch
   edges checked against the code, 3.5% to 4.1% were wrong. See "Another kind of content: a
   Graphify graph".
11. **Added on 14 December 2026: installed the way Graphify installs itself, the graph changes
   nothing either.** With Graphify's own rules in the system prompt, its hooks before every search
   and read, its command line and a graph whose communities a model named, sessions that had the
   code queried the graph in 22% of the cases and scored 0.84 for the same cost as without it.
   With the hooks set to refuse, 87% made one query and went back to the code: the same 0.84, for
   8% more. Without the code the full command line scored 0.14, no better than the MCP server
   (0.18), at three times the waiting. See "Graphify as it installs itself".
12. **Added on 15 December 2026: on Graphify's own ground, one large repository and a limit of 14
   steps, nothing changed.** On ERPNext (36 tasks, Sonnet with and without the limit, Opus with
   it, 720 sessions) neither the wiki, written thoroughly, nor the graph, served or installed,
   beat the checkout in any setting: every score difference is between −0.03 and +0.01. The limit
   stopped one session of 720, since a session answers in six or seven steps. No session told to
   start with the wiki or the graph opened it (0 of 360). The answers are near the top of the
   scale here (0.94 to 0.97), which leaves little room to gain. See "Graphify's own conditions:
   ERPNext".

So for answering questions about code that an agent can read, these models do as well from local
checkouts as with the wikis. What the wikis bought in the first corpus is a tenth of the cost and of
the time, in the one setting where the agent starts with no code and is told to consult them; the
second corpus did not show that saving.

## What was compared

The same question about a multi-repository system is answered by sessions of Claude Code that
differ in one thing only: what they are given to look at. Each way of equipping a session is an
"arm".

| Arm | Code | Wikis over MCP | Prompt mentions the wikis |
| --- | --- | --- | --- |
| `closed` | none | no | – |
| `clones` | every repository checked out | no | – |
| `kb` | every repository checked out | yes | no |
| `kb-told` | every repository checked out | yes | yes, one sentence |
| `fetch` | none at the start; a tool checks out one repository on request | no | – |
| `fetch-kb` | as `fetch` | yes | no |
| `fetch-kb-told` | as `fetch` | yes | yes, one sentence |
| `kb-only` | none | yes | yes |

`clones` is the control: an agent with the repositories on disk and nothing else. `fetch` stands for
an agent that clones what it decides it needs. `closed` measures what the model knows from its
training, so that tasks it can answer from memory can be set aside. `kb-only` measures how much of
an answer the wikis hold by themselves.

The sentence of the arms that are told is: "Architecture wikis of these repositories and of the
system as a whole are served by the `atlas` tools. Start with them to find where the answer lies,
then confirm the details in the code." It is what a team would put in its agent instructions.

### The sessions

- Claude Code 2.1.322, driven through the Claude Agent SDK 0.3.322, on Windows. Every record keeps
  the model and the version the session itself reported at its start.
- Models: Claude Opus 5.5 and Claude Sonnet 5.5, each at its default effort.
- Tools: `Read`, `Glob`, `Grep` and nothing else: no shell, no subagents, no web. The arms that
  fetch have one tool more, which copies a prepared checkout into the session's directory.
- No settings of the machine are loaded: no `CLAUDE.md`, memory, hooks, skills or other MCP servers.
  Claude Code still reports what is built into it: every record counts the same 20 skills and 4
  plugins (`skills`, `plugins`), in every arm. A session has no tool that runs a skill, and none
  was run. In 14 sessions of the second corpus the model asked for a shell; the call was refused
  each time ("No such tool available").
- The wikis are served by the Atlas MCP server as shipped, with its own instructions and its five
  tools (`find_knowledge_base`, `get_overview`, `search`, `read_page`, `get_relationships`), loaded
  from the first turn and not behind tool search.
- The prompt is the same in every arm apart from the sentence that says where the code is, and asks
  for at most 350 words with citations of `<repo>/<path>:<line>`.
- Limits: 60 turns and $5 per session. No session reached either.

### The repositories

Nine public repositories of `github.com/ministryofjustice` that together manage the users of HMPPS
services: a TypeScript user interface (`hmpps-manage-users`), five Kotlin services
(`hmpps-manage-users-api`, `hmpps-external-users-api`, `nomis-user-roles-api`, `hmpps-audit-api`,
`token-verification-api`) and three shared libraries (`hmpps-kotlin-lib`, `hmpps-spring-boot-sqs`,
`hmpps-typescript-lib`). Each has between none and two stars and between 0.4 and 16 thousand lines
of main code. They are really connected: HTTP calls from the interface to the aggregating API and on
to three services, audit events over SQS, and libraries that the services build on.

The set was chosen to be little known. A first pilot on five repositories of the fastify family had
shown why that matters: there the model answered 0.78 of the expected facts with no code at all.

### The wikis

Atlas generated one wiki per repository and one system wiki over the nine, with Claude Opus 5.5 at
its default effort: 104 pages, $32.04 of API-equivalent usage, 35 minutes. The pages are in
`stores/hmpps/kbs/`, the commit and the cost of each in `stores/hmpps/manifest.json`.

### The tasks

36 questions, each with a reference answer, the facts a correct answer states (258 in all, 107 of
them marked vital) and plausible statements that are false (108).

| Kind | Tasks | What it asks |
| --- | --- | --- |
| `cross-flow` | 17 | Trace a request or an event through several repositories. |
| `impact` | 12 | What a planned change in one repository breaks in others. |
| `lookup` | 4 | A fact inside one repository. |
| `single-how` | 3 | How one repository does something. |

The tasks were written by agents on Claude Opus 5.5 that had the checkouts and no access to the
wikis, and every fact was then checked against the code by other agents: two factual errors and
about twenty imprecise statements were corrected, and four tasks that duplicated others were
dropped. The author of this report did not have the tasks reviewed by a person.

### Scoring

A judge, Claude Opus 5.5, reads one answer and says for every fact and every false statement of the
task whether the answer asserts it, contradicts it or says nothing. It sees the statements in random
order without knowing which are true, it does not see the code or the arm, and words that would
give the arm away ("wiki", "knowledge base", "Atlas", "MCP") are replaced first.

`score` = the weighted share of facts asserted (a vital fact weighs twice), less the share of
statements the answer got wrong (a fact contradicted, a false statement asserted). It runs from 0
to 1. `correct` means every vital fact asserted and nothing false.

Cost is the estimate of Claude Code at list prices. Time is the time the session waited for the
model.

Comparisons are paired by task: the mean of a task's trials in one arm against the same task in the
other, then a 95% interval from the t distribution over the tasks and an exact sign-flip test.

## Results when the task names the repositories

In this series the prompt lists the nine repositories with their commits. 36 tasks; on Sonnet two
trials of `clones`, `kb`, `fetch` and `fetch-kb` and one of the others; on Opus one full trial of
every arm and ten tasks of a second trial of the four main arms. 760 sessions, all of which ended
normally, all judged.

### Claude Opus 5.5

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Model time | Called the wiki |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `closed` | 36 | 0.30 | 0.94 | 11% | $0.06 | 23 s | – |
| `clones` | 46 | 0.92 | 0.02 | 96% | $0.38 | 55 s | – |
| `kb` | 46 | 0.92 | 0.00 | 96% | $0.39 | 52 s | 0 of 46 |
| `kb-told` | 36 | 0.91 | 0.00 | 94% | $0.36 | 49 s | 1 of 36 |
| `fetch` | 46 | 0.91 | 0.00 | 98% | $0.38 | 54 s | – |
| `fetch-kb` | 46 | 0.92 | 0.02 | 96% | $0.39 | 55 s | 0 of 46 |
| `fetch-kb-told` | 36 | 0.92 | 0.03 | 94% | $0.37 | 52 s | 10 of 36 |
| `kb-only` | 36 | 0.70 | 0.31 | 53% | $0.25 | 38 s | 36 of 36 |

### Claude Sonnet 5.5

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Model time | Called the wiki |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `closed` | 36 | 0.09 | 0.78 | 3% | $0.02 | 12 s | – |
| `clones` | 72 | 0.85 | 0.15 | 82% | $0.16 | 30 s | – |
| `kb` | 72 | 0.84 | 0.11 | 89% | $0.15 | 27 s | 0 of 72 |
| `kb-told` | 36 | 0.83 | 0.11 | 89% | $0.15 | 28 s | 0 of 36 |
| `fetch` | 72 | 0.84 | 0.15 | 83% | $0.16 | 31 s | – |
| `fetch-kb` | 72 | 0.87 | 0.08 | 93% | $0.15 | 30 s | 1 of 72 |
| `fetch-kb-told` | 36 | 0.86 | 0.06 | 89% | $0.15 | 29 s | 17 of 36 |
| `kb-only` | 36 | 0.66 | 0.39 | 50% | $0.10 | 20 s | 36 of 36 |

### What the tables say

**1. A session that has the code does not open the wiki unless told to.** Of 236 sessions that had
both the wikis and a way to the code and were told nothing, one called a wiki tool. The MCP server
was connected in every one of them and its tools were in the prompt from the first turn.

**2. Telling it helps only when the code is not already on disk.** With every checkout in place and
the sentence in the prompt, one session of 72 called the wiki. With nothing checked out and the same
sentence, 27 of 72 did (Sonnet 17 of 36, Opus 10 of 36). The others fetched the repositories they
judged necessary from the names and went straight to the code.

**3. Quality with the wikis and without is the same.** Paired differences, treatment against
control, 95% intervals:

| Comparison | Model | Score | Cost | Model time |
| --- | --- | --- | --- | --- |
| `kb` vs `clones` | Opus | −0.00 [−0.02, +0.02] | ×1.01 [0.96, 1.07] | ×0.92 [0.88, 0.97] |
| `kb` vs `clones` | Sonnet | −0.00 [−0.03, +0.02] | ×0.92 [0.86, 0.98] | ×0.92 [0.88, 0.96] |
| `kb-told` vs `clones` | Opus | −0.01 [−0.04, +0.02] | ×0.96 [0.91, 1.01] | ×0.89 [0.85, 0.93] |
| `kb-told` vs `clones` | Sonnet | −0.02 [−0.06, +0.02] | ×0.95 [0.88, 1.01] | ×0.92 [0.88, 0.96] |
| `fetch-kb` vs `fetch` | Opus | +0.01 [−0.03, +0.04] | ×1.01 [0.96, 1.07] | ×1.00 [0.96, 1.04] |
| `fetch-kb` vs `fetch` | Sonnet | +0.03 [−0.00, +0.06] | ×0.96 [0.91, 1.01] | ×0.96 [0.92, 1.00] |
| `fetch-kb-told` vs `fetch` | Opus | +0.01 [−0.02, +0.04] | ×0.96 [0.90, 1.02] | ×0.96 [0.92, 1.00] |
| `fetch-kb-told` vs `fetch` | Sonnet | +0.02 [−0.04, +0.08] | ×1.00 [0.92, 1.08] | ×0.93 [0.87, 0.99] |
| `fetch` vs `clones` | Opus | −0.01 [−0.03, +0.02] | ×1.03 [0.97, 1.08] | ×0.99 [0.94, 1.04] |
| `fetch` vs `clones` | Sonnet | −0.01 [−0.03, +0.01] | ×0.97 [0.92, 1.03] | ×1.03 [0.98, 1.07] |

No score interval excludes zero. Two things in the table need a caution rather than a conclusion.
The sessions of `kb` spent about 8% less model time than `clones` on both models although they never
called the wiki: the only difference between those arms is that the MCP server and its instructions
are present, so whatever shortens the session is not the content of the wikis. And `fetch-kb`
scored 0.03 above `fetch` on Sonnet (p = 0.07) with the wiki called in one session of 72: a
difference of that size appears here without any cause, which is the measure of how small an effect
this benchmark can see.

**4. Where the wiki was really used, the answer was the same and came somewhat sooner.** The
sessions of `fetch-kb-told` that called the wiki, against `fetch` on the same tasks: on Sonnet
(17 sessions) score −0.01 [−0.06, +0.03], cost ×0.93 [0.84, 1.02], model time ×0.87 [0.80, 0.94]; on
Opus (10 sessions) score −0.02 [−0.10, +0.07], cost ×0.98, model time ×0.93 [0.85, 1.02]. The session
chose by itself whether to call the wiki, so this is an observation and not an experiment. The
number of repositories a session fetched did not fall with the wikis: about 2.5 per session in every
arm that fetches, 99% of them repositories the task really needs.

**5. The wikis alone are much worse than the code, and cheaper.** `kb-only` against `clones`:

| Model | Score | Cost | Model time | Cross-repository tasks | Single-repository tasks |
| --- | --- | --- | --- | --- | --- |
| Opus | −0.22 [−0.30, −0.14] | ×0.67 [0.61, 0.72] | ×0.69 [0.65, 0.74] | 0.65 against 0.90 | 0.92 against 0.99 |
| Sonnet | −0.18 [−0.25, −0.12] | ×0.61 [0.54, 0.69] | ×0.66 [0.61, 0.71] | 0.60 against 0.81 | 0.91 against 0.98 |

An answer from the wikis alone asserts 0.3 to 0.4 false statements on average, against 0.02 (Opus)
and 0.15 (Sonnet) with the code, and half of such answers are fully correct. The loss is in the
questions that cross repositories and ask for detail: status codes, the order of checks, which
field carries what. On questions about one repository the wiki holds almost the whole answer.

**6. Part of this set is known to Opus.** Without code Opus scored 0.30 and answered nine tasks of
36 at 0.6 or better; Sonnet scored 0.09 and answered one. On the 27 tasks Opus does not know the
comparisons are the same: `kb` vs `clones` −0.01 [−0.03, +0.02], `kb-only` vs `clones` −0.26
[−0.36, −0.15].

### Noise

On Sonnet the score of the same task in the same arm differs between two trials with a standard
deviation of 0.08, and the per-task difference between two arms has a standard deviation of 0.07 to
0.11. With 36 tasks a true difference of about 0.04 to 0.05 would be found four times out of five;
anything smaller is beyond this benchmark.

## Results when the task does not name the repositories

The first series makes one thing easy: the prompt lists the nine repositories, so a session never
has to find out where to look. The second series removes that.

### What changed

- **Forty repositories.** The nine and 31 others of the same organisation, chosen to be confusable
  with them: other services about users, staff and authentication (`hmpps-prison-users-api`,
  `hmpps-staff-lookup-service`, `hmpps-user-preferences`, `hmpps-launchpad-auth`), other aggregating
  APIs, other front ends, the project templates, the shared front-end libraries.
- **Nothing in the prompt says which matter.** The prompt says only that the organisation has forty
  repositories. A tool, `list_repositories`, returns the name and the GitHub description of each, as
  `gh repo list` would.
- **The questions name no repository.** Each of the 36 questions was reworded by an agent on Opus
  and reviewed: it names the product an engineer would name ("the Manage Users admin UI", "the
  central HMPPS audit service") and none of the repositories, and the route an answer passes
  through is left for the session to find. The facts a correct answer states are the same. A test
  fails if a prompt of this suite contains a repository name.
- **Wikis for all forty.** The nine keep their wikis. The 31 new ones were generated with Claude
  Sonnet 5.5 ($15.79, 12 minutes), and two more system wikis were composed over groups of the new
  repositories ($0.74), so that the system wiki of the nine is not the only one in the store. The
  store holds 43 knowledge bases and 330 pages.
- **Sonnet only**, 36 tasks, five arms; two trials of `fetch` and `fetch-kb-told`, one of the
  others. 252 sessions, all ended normally, all judged.

### Claude Sonnet 5.5, forty repositories

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Model time | Called the wiki | Repositories fetched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `clones` | 36 | 0.86 | 0.08 | 86% | $0.17 | 32 s | – | all 40 on disk |
| `kb-told` | 36 | 0.86 | 0.03 | 89% | $0.16 | 33 s | 2 of 36 | all 40 on disk |
| `fetch` | 72 | 0.89 | 0.03 | 93% | $0.17 | 34 s | – | 2.5 |
| `fetch-kb` | 36 | 0.89 | 0.00 | 92% | $0.17 | 33 s | 5 of 36 | 2.5 |
| `fetch-kb-told` | 72 | 0.88 | 0.03 | 90% | $0.16 | 30 s | 59 of 72 | 2.5 |

| Comparison | Score | Cost | Model time |
| --- | --- | --- | --- |
| `kb-told` vs `clones` | +0.01 [−0.03, +0.04] | ×0.96 [0.91, 1.01] | ×1.01 [0.94, 1.08] |
| `fetch-kb` vs `fetch` | 0.00 [−0.02, +0.02] | ×0.98 [0.94, 1.03] | ×0.97 [0.94, 1.00] |
| `fetch-kb-told` vs `fetch` | −0.01 [−0.03, +0.02] | ×0.90 [0.85, 0.96] | ×0.88 [0.84, 0.92] |
| `fetch` vs `clones` | +0.03 [+0.00, +0.06] | ×1.02 [0.95, 1.09] | ×1.07 [1.01, 1.13] |

### What the tables say

**1. Not being told which repositories matter cost nothing.** A `fetch` session called
`list_repositories` once, fetched 2.5 repositories of the forty, and 99% of what it fetched was
needed; it had every repository the task needs in 58 sessions of 72, the same share as when the
repositories were named (55 of 72). The scores are no lower than in the first series (0.86 to 0.89
against 0.83 to 0.87 for the same model and arms). The names and one-line descriptions of the
repositories were enough of a map.

**2. Told to, a session without checkouts now uses the wiki.** 59 sessions of 72 (82%), against
17 of 36 when the repositories were named. Untold it is 5 of 36, against 1 of 72. With all forty
checkouts on disk the sentence still does not work: 2 sessions of 36.

**3. Using the wiki made the session cheaper and shorter, not better.** `fetch-kb-told` against
`fetch`, over 36 tasks with two trials each: the same score, 10% less cost (p = 0.001) and 12% less
model time. The saving is the same on cross-repository tasks (cost ×0.92, time ×0.90) and larger on
single-repository ones (×0.82 and ×0.81, seven tasks). A session that used the wiki made one search
in it on average (60 calls of `search`, 14 of `read_page`, 2 of `get_relationships` in 72 sessions)
and then needed fewer steps in the code: 8.2 model calls and 12.3 file-tool calls against 9.1 and
15.0. It did not fetch fewer repositories.

**4. All forty checkouts on disk were slightly worse than fetching.** `fetch` scored 0.03 above
`clones` (p = 0.035) and took 7% more model time. The difference is at the edge of what this
benchmark can see and is one of many comparisons made, so it is reported and not explained.

### What it would take to pay for the wikis

A reading of the numbers, not a measurement. The saving is about $0.017 and 4 seconds of model time
per question on Sonnet. Generating the wikis cost $0.51 per repository on Sonnet and $3.16 on Opus.
At Sonnet's price for both, the wikis of forty repositories ($20) are paid for after about 1,200
questions asked by an agent that starts without the code and is told to use the wikis; with wikis
written by Opus ($126) it is about 7,400. Wikis that go stale and have to be updated push those
numbers up. The benchmark did not measure whether the wikis
written by Sonnet serve as well as those written by Opus: here the nine repositories the questions
are about had Opus wikis.

## The code over MCP

Added on 8 December 2026, after the Atlas MCP server learned to serve the code of the repositories:
three read-only tools over the clone it keeps of each one (`search_code`, a regular expression over
one repository; `read_file`, 400 lines at a time; `find_files`, a glob). The question: does an agent
that has no checkout, and is pointed at Atlas alone, then answer as well as one with the code on disk?

### What was run

One arm more, `kb-code`, in the series that names the repositories: no checkout, no file tools, the
MCP server with its five wiki tools and the three code tools, and the sentence "Architecture wikis of
these repositories and of the system as a whole are served by the `atlas` tools, and so is their
code. Start with the wikis to find where the answer lies, then confirm the details in the code."
36 tasks, one trial, Claude Sonnet 5.5 on the same Claude Code 2.1.322, judged by the same judge.
All 36 sessions ended normally. The other arms are the recorded ones; they were not run again.

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Model time | Model calls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `kb-only` | 36 | 0.66 | 0.39 | 50% | $0.10 | 20 s | 5.6 |
| `kb-code` | 36 | 0.83 | 0.14 | 89% | $0.16 | 27 s | 7.0 |
| `clones` | 72 | 0.85 | 0.15 | 82% | $0.16 | 30 s | 6.6 |
| `fetch-kb-told` | 36 | 0.86 | 0.06 | 89% | $0.15 | 29 s | 7.2 |

| Comparison | Score | Cost | Model time |
| --- | --- | --- | --- |
| `kb-code` vs `kb-only` | +0.17 [+0.10, +0.24] | ×1.65 [1.50, 1.82] | ×1.39 [1.32, 1.46] |
| `kb-code` vs `clones` | −0.01 [−0.04, +0.02] | ×1.01 [0.94, 1.08] | ×0.91 [0.87, 0.96] |
| `kb-code` vs `fetch-kb-told` | −0.02 [−0.09, +0.04] | ×1.03 [0.95, 1.13] | ×0.96 [0.90, 1.01] |

### What the tables say

**1. The gap of the wikis alone is closed.** On the cross-repository tasks the difference to
`kb-only` is +0.21 [+0.13, +0.30]; on the seven single-repository ones the wikis were already close
(0.95 with the code against 0.91). False statements fell from 0.39 per answer to 0.14, the level of
a session with checkouts. The one task on which Sonnet fails with checkouts too (m23) it fails here.

**2. It costs what reading checkouts costs.** The same $0.16 per question as `clones`, 65% more than
the wikis alone. Reading code in bounded pieces through a server did not take more model calls than
reading files on disk (7.0 against 6.6), and took 9% less model time.

**3. The sessions did not read the wikis.** Told to start with them, 35 sessions of 36 went from
`find_knowledge_base` (which gives the id a code tool needs) straight to the code: 185 calls of
`search_code`, 263 of `read_file`, 15 of `find_files`, against no call of `read_page` or `search` and
one of `get_relationships`. This is the first series again: a session that can read the code does.
So this arm measures the code tools, and says nothing in favour of the wikis.

**4. No reason for a router.** Whether the wikis suffice for a question is not something the
question shows. Of the 29 cross-repository tasks `kb-only` was fully correct on 11 on Sonnet and 12
on Opus, and the two models agree on only 7 of them; every `kb-only` answer of Sonnet hedges, right
or wrong. An oracle that skipped the code exactly where the wikis suffice would save about $0.03 of
$0.16 per question on Sonnet. The agent is left to decide for itself.

### Limits of this addition

- One trial on one model: the benchmark sees differences of about 0.05, not smaller ones. Opus was
  not run.
- The prompt of this arm has a sentence no other arm has, and its tools differ from `Read`, `Glob`
  and `Grep` on a local checkout: this compares two ways to the same code, not one change.
- It measures an agent outside Atlas that uses the MCP server. Ask, the chat inside Atlas, was given
  the clones in the same change, with file tools of its own and another prompt; it was tried by hand
  and not measured.
- The repositories are small. Whether search over a served clone holds up on a repository a hundred
  times larger was not measured.

Recorded cost of the addition: $5.77 for the 36 sessions and $0.20 for a trial session; the 36 judge
calls are not recorded.

## A second corpus: Micronaut

Added on 12 and 13 December 2026. The first corpus is nine to forty small services of one
organisation. This one is the opposite in two ways: the repositories are large and well known. It
asks whether the findings hold there, what a better generator buys, and how much of a page is true.

### What was run

- **Repositories.** 25 repositories of `micronaut-projects`, each at a release tag. Seven are large
  by Atlas's own count (200 product source files or more in five units or more): `micronaut-aws`,
  `-core`, `-data`, `-mcp`, `-openapi`, `-security`, `-serialization`.
- **Tasks.** 90 were written from the code (`bench/tasks/micronaut/`) and answered closed-book by
  both models first (runs `closed-sonnet` and `closed-opus`: 0.25 and 0.40 on average). A task that
  either model answered at 0.5 or better from memory was dropped, by a rule fixed beforehand. 46
  remain, and every series below is those 46.
- **Three sets of wikis**, each with four system wikis over the 25 repositories:
  `micronaut` (Sonnet, every repository an overview, 240 pages), `micronaut-thorough` (the same, with
  the seven large repositories written at the thorough depth or deepened, 250 pages) and
  `micronaut-opus` (Opus, overviews, 291 pages).
- **Sessions.** Claude Sonnet 5.5 on Claude Code 2.1.322, two trials, judged by Claude Opus 5.5.
  920 sessions, all ended normally.

### The task names the repositories

Suite `micronaut`, run `main-sonnet`, wikis written by Sonnet.

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Model time | Opened a wiki |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `clones` | 92 | 0.85 | 0.14 | 83% | $0.11 | 25 s | |
| `kb` | 92 | 0.84 | 0.17 | 80% | $0.11 | 24 s | 0 of 92 |
| `kb-told` | 92 | 0.84 | 0.14 | 83% | $0.11 | 24 s | 0 of 92 |
| `kb-only` | 92 | 0.18 | 0.12 | 10% | $0.06 | 14 s | 92 of 92 |
| `kb-code` | 92 | 0.84 | 0.13 | 78% | $0.12 | 24 s | 2 of 92 |

| Comparison | Score | Cost |
| --- | --- | --- |
| `kb` vs `clones` | −0.01 [−0.03, +0.02] | ×0.97 |
| `kb-code` vs `clones` | −0.01 [−0.02, +0.01] | ×1.03 |
| `kb-only` vs `clones` | −0.67 | ×0.50 |

**1. With the code, nobody opened a wiki.** Not one session of 184, whether told to start with the
wikis or not; on the first corpus it was 3 of 108 when told. The score is the same as without them.

**2. The wikis alone are far from the code.** 0.18 against 0.85, and 25 of the 46 tasks at zero. On
the first corpus the same arm scored 0.66. The answers did not turn into inventions: false
statements stay at 0.12 per answer, so a session mostly said what the pages have and stopped.

**3. The code over MCP holds on large repositories.** `kb-code` scored as `clones` did and cost 3%
more. That was the open question in "Limits of this addition" above. As before, the sessions went
to the code and left the wikis alone (2 of 92 read one).

### The task does not name the repositories

Suite `micronaut-open`, run `open-sonnet`: nothing checked out, 25 repositories listed with their
GitHub descriptions, the same wikis.

| Arm | Sessions | Score | Cost | Model time | Repositories fetched | Opened a wiki |
| --- | --- | --- | --- | --- | --- | --- |
| `fetch` | 92 | 0.85 | $0.13 | 30 s | 1.4 | |
| `fetch-kb` | 92 | 0.86 | $0.13 | 28 s | 1.4 | 6 of 92 |
| `fetch-kb-told` | 92 | 0.85 | $0.13 | 27 s | 1.4 | 64 of 92 |

| Comparison | Score | Cost | Model time |
| --- | --- | --- | --- |
| `fetch-kb-told` vs `fetch` | +0.00 [−0.03, +0.03] | ×0.99 [0.95, 1.04] | ×0.92 [0.89, 0.96] |

**4. The saving of the first corpus did not repeat.** This is the setting where the wikis paid
there (×0.90 in cost). Here the cost is the same. Model time fell by 8%, and it fell by 7% in
`fetch-kb` as well, where 6 sessions of 92 opened a wiki: the wikis' content cannot be what saved
it. A session fetched 1.4 repositories, 99% of them needed, with or without the wikis: a name such
as `micronaut-security` already says where to look.

### Three generators, the wikis alone

The `kb-only` arm again on the two other sets (suites `micronaut-thorough` and `micronaut-opus`, run
`kbonly-sonnet`), paired by task with the one above (`bench/compare-stores.ts`).

| Tasks | Sonnet, overview | Sonnet, thorough | Opus, overview |
| --- | --- | --- | --- |
| All 46 | 0.18 | 0.28 (+0.10 [+0.04, +0.16]) | 0.37 (+0.19 [+0.12, +0.25]) |
| Only large repositories, 24 | 0.07 | 0.23 | 0.18 |
| A large repository among others, 14 | 0.16 | 0.22 | 0.46 |
| No large repository, 8 | 0.54 | 0.54 | 0.78 |
| False claims per answer, all | 0.12 | 0.18 | 0.20 |

**5. Depth helps where it was applied, a stronger generator helps everywhere, neither is enough.**
The thorough depth moved the tasks on the large repositories and nothing else, as it should: it
changes only those wikis. Opus wikis are better on every cut and best where the repositories are
small. The best of the three is still 0.48 below the code, and the answers that say more also
assert more that is false.

### How much of a page is true

`bench/audit.ts` takes pages of every repository wiki (`architecture.md`, `interfaces.md` and two
component pages picked by a seeded shuffle), has Sonnet list eight checkable statements of each
without seeing the code, and has a model with read access to the clone say of each whether the code
supports it, contradicts it, or leaves it undecided. Opus is the first verifier and Sonnet the
second. `bench/audit-severity.ts` then sorts the contradicted statements by how much the error
matters. Records are in `audit/`.

| Wikis | Statements | Contradicted, Opus | Contradicted, Sonnet | By both | By either | Pages with one or more |
| --- | --- | --- | --- | --- | --- | --- |
| Sonnet, overview | 792 | 7.1% | 4.3% | 3.8% | 7.7% | 36 of 99 |
| Opus, overview | 792 | 2.7% | 2.5% | 0.8% | 4.4% | 17 of 99 |

- By kind of page in the Sonnet wikis: `interfaces.md` 13.5%, `architecture.md` 5.5%, component
  pages 4.6%. In the Opus wikis `architecture.md` is the worst at 5.5%.
- By weight (Opus verdicts): 24 substantive, 27 a detail and 5 a quibble of 56 in the Sonnet wikis;
  12 substantive and 9 a detail of 21 in the Opus wikis.
- On the seven large repositories, 224 statements each: 7.6% contradicted in the overviews, 3.1%
  in the thorough wikis.

**6. Nine statements in ten hold, and a reader cannot tell which do not.** A wiki written by Sonnet
has an error on about one page in three, and close to half of the errors are of substance.

**7. The verifiers agree on the rate and not on the cases.** They give the same verdict on 95% of
the statements, but of the statements either calls contradicted they agree on about half in the
Sonnet wikis and a fifth in the Opus ones. The rates are therefore a range, and
`audit/review-sample.md` holds 36 verdicts for a person to check against the code. That check has
not been made.

### Limits of this addition

- One model for the sessions (Sonnet), two trials. Opus was not run on this corpus.
- 46 tasks kept of 90: what remains is what the models do not remember, which favours the code and
  the wikis alike over memory but may not be what a user asks.
- The audit samples four pages of a wiki and eight statements of a page, chosen by a model: it
  measures the statements a model finds checkable, and says nothing of what a page leaves out.
  System wikis were not audited.
- The same two models write the wikis, pick the statements and verify them. Opus found fewer errors
  in Opus pages than Sonnet did on a first sample, which is why both verified every page.
- The thorough set is not thorough throughout: `micronaut-core` was written at the thorough depth,
  the six other large repositories were deepened from their overviews, which added few pages.
- Nothing here measures a person reading the wikis, or a wiki that has gone stale.

## Another kind of content: a Graphify graph

Added on 13 December 2026. [Graphify](https://github.com/Graphify-Labs/graphify) (version 0.9.129,
Apache-2.0) builds a knowledge graph of a codebase and serves it over MCP. The wikis are prose a
model wrote about the code; the graph is structure a parser took out of it. This addition puts the
graph where the wikis were, on the Micronaut corpus, with the same tasks, model and judge.

### What was run

- **The graph.** One graph over the 25 checkouts, built with `graphify extract --code-only` and
  `GRAPHIFY_BACKEND=none`: tree-sitter and Graphify's own resolution passes, no model. 31,788 code
  files gave 253,315 nodes (files, classes, methods), 883,383 edges (imports, references, calls,
  inheritance, dispatch) and 7,657 communities in 7 minutes on one machine, for no usage. The file
  is 603 MB, above Graphify's default limit of 512 MB, which had to be raised.
- **What was left out.** Graphify can also send documents to a model and have a model name the
  communities. On one repository (`micronaut-session`, Sonnet) the document pass read 29 files for
  248 thousand input tokens and added 30 nodes to 1,109; half of the files gave nothing. The corpus
  has 2,061 such files, so the pass was not run. Graphify's wiki export was tried on the same
  repository: 97 pages of link lists written from a template, no prose. The comparison is
  therefore the code graph against the wikis, each as its tool serves it.
- **Arms.** Five, each the mirror of a wiki arm: `graph` and `graph-told` (checkouts and the
  graph), `graph-only` (the graph and no code), `graph-code` (the `kb-code` arm with the graph
  added) and `kb-graph-only` (the wikis and the graph, no code). Graphify's MCP server ran as it is
  shipped, over stdio, one per session; its three tools that call `gh` were not offered. It has
  no server instructions, so the arms that are told get one sentence saying what the graph is.
- **Sessions.** 460 on Claude Sonnet 5.5, two trials, added to the run `micronaut/main-sonnet` and
  judged by Claude Opus 5.5. All ended normally.

### The sessions

| Arm | Sessions | Score | False claims per answer | Fully correct | Evidence files found | Cost | Model time | Called the graph |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `clones` | 92 | 0.85 | 0.14 | 83% | 0.76 | $0.11 | 25 s | |
| `graph` | 92 | 0.86 | 0.05 | 85% | 0.74 | $0.11 | 25 s | 0 of 92 |
| `graph-told` | 92 | 0.85 | 0.13 | 82% | 0.74 | $0.11 | 24 s | 0 of 92 |
| `kb-code` | 92 | 0.84 | 0.13 | 78% | 0.74 | $0.12 | 24 s | |
| `graph-code` | 92 | 0.85 | 0.15 | 83% | 0.73 | $0.12 | 24 s | 1 of 92 |
| `kb-only` | 92 | 0.18 | 0.12 | 10% | 0.22 | $0.06 | 14 s | |
| `graph-only` | 92 | 0.18 | 0.21 | 3% | 0.55 | $0.11 | 18 s | 92 of 92 |
| `kb-graph-only` | 92 | 0.29 | 0.22 | 17% | 0.57 | $0.11 | 19 s | 81 of 92 |

| Comparison | Score | Cost |
| --- | --- | --- |
| `graph-told` vs `clones` | +0.00 [−0.02, +0.03] | ×0.96 [0.92, 1.00] |
| `graph-code` vs `kb-code` | +0.01 [−0.01, +0.03] | ×1.03 [0.99, 1.07] |
| `graph-only` vs `kb-only` | −0.00 [−0.10, +0.10] | ×1.93 [1.71, 2.19] |
| `kb-graph-only` vs `kb-only` | +0.11 [+0.06, +0.17] | ×1.87 [1.66, 2.10] |
| `kb-graph-only` vs `graph-only` | +0.12 [+0.04, +0.20] | ×0.96 [0.84, 1.11] |
| `graph-only` vs `clones` | −0.67 [−0.74, −0.60] | ×0.96 [0.83, 1.11] |

"Evidence files found" is the share of the files a task's answer rests on that the session named
or opened. Wall time is not in the table: a graph session waits about twenty seconds more while
its server loads the file.

**1. With the code, nobody called the graph.** One call in 276 sessions, whether the code was on
disk or served over MCP, told to start with the graph or not. That is what the wikis got on this
corpus (0 of 184), and the scores are those of the code alone. The three arms that never called it
are in effect three more runs of `clones`, and they scored 0.85 to 0.86.

**2. Alone, the graph is worth what the wikis are, on other tasks.** 0.18 each, against 0.85 with
the code. The graph left 17 tasks of 46 at zero and the wikis 25; the graph was ahead by more than
0.1 on 14 tasks and the wikis on 11. By category:

| Category | Tasks | `clones` | `kb-only` | `graph-only` | `kb-graph-only` |
| --- | --- | --- | --- | --- | --- |
| Where a change goes | 5 | 0.77 | 0.05 | 0.39 | 0.39 |
| What a change affects | 4 | 0.70 | 0.10 | 0.35 | 0.38 |
| A flow across repositories | 2 | 0.86 | 0.14 | 0.29 | 0.38 |
| How one module works inside | 12 | 0.92 | 0.00 | 0.05 | 0.04 |
| An extension contract | 9 | 0.86 | 0.18 | 0.13 | 0.32 |
| What a module depends on | 8 | 0.80 | 0.36 | 0.22 | 0.42 |
| How one thing is done | 5 | 0.90 | 0.48 | 0.12 | 0.46 |
| A lookup | 1 | 1.00 | 0.44 | 0.00 | 0.39 |

The graph answers where something is and what touches it. It has no method bodies, so it cannot
say what the code does, and the sessions said so. The wikis answer what a module is for and how it
is meant to be used, where a page happens to cover it.

**3. The graph finds the place and the session cannot read it.** A `graph-only` session named 55%
of the files an answer rests on; a `kb-only` session 22%, a session with the code 76%. The score
did not follow, because naming the file is not the answer. A graph session also asserted more
that is false (0.21 per answer against 0.12): it inferred behaviour from names and edges.

**4. Together they add up, and stay far from the code.** `kb-graph-only` scored 0.29, which is
what taking the better of the two on every task would give (0.29). It is +0.11 over either alone,
at the cost of a graph session, and 0.56 below the code. The wikis written by Opus scored 0.37
alone in the same arm; nothing was run with those wikis and the graph together.

**5. A graph session costs twice a wiki session.** $0.11 against $0.06: eight calls on average
(`get_neighbors`, `query_graph`, `get_node`), each returning lists of nodes and edges.

### How much of the graph is true

The same audit as for the pages, on edges instead of statements. 370 edges between files of one
repository's product code (`src/main`), up to sixteen a repository: calls the parser resolved
(`EXTRACTED`), calls Graphify's resolver inferred by name and arity (`INFERRED`, confidence 0.85),
and dispatch edges from a method to its overrides. Each was worded as a statement with both files
and lines and given to the two verifiers with the clone. Records are in `audit/graphify-edges/`.

| Kind of edge | Edges | Wrong, by either verifier | By both |
| --- | --- | --- | --- |
| Calls, inferred | 138 | 10 (7.2%) | 9 |
| Calls, extracted | 141 | 3 (2.1%) | 3 |
| Dispatch to an override | 91 | 2 (2.2%) | 1 |
| All | 370 | 15 (4.1%) | 13 (3.5%) |

- 11 of the 15 are a call resolved to the wrong overload of the right method name, which name and
  arity cannot tell apart. The other 4 point at a method of another class.
- The verifiers called 44 edges contradicted in all. 29 of those are not errors of the graph but
  of the statement written for it (a constructor call points at the class node, so "declared at
  line N" named the class); `bench/graphify/classify-edges.cjs` separates them by the verifier's
  note, and `audit/graphify-edges.classified.json` lists every one.
- The pages measured 3.8% to 7.7% (Sonnet) and 0.8% to 4.4% (Opus) on the same corpus. An edge is
  a much smaller statement than a sentence of a page, so the rates are near each other and the
  things measured are not.
- What the graph lacks was not counted. 5,138 files, most of them Groovy tests, had syntax errors
  for the parser, 1,742 gave no symbols (Gradle build files among them), and SQL was skipped.

### One query, as asked

Each task's question was sent once to Graphify's `query_graph` and to the wiki `search`
(`bench/graphify/retrieval.ts`, output in `graphify/retrieval.txt` and `retrieval-wiki.txt`).
The graph's reply named 33% of the evidence files at its default size of 2,000 tokens (7,300
characters) and 61% at 8,000 (25,000 characters), and at least one for 43 and 45 of the 46 tasks.
The wiki search takes 300 characters and every question is longer, so it got the first 300: its
reply (3,500 characters) named 4% of the files by path and 9% by file name, at least one for 9 and
14 tasks. This is a measure of finding files, which is what the graph is an index of and the wikis
are not: a page cites files where it explains something, and a search returns sections of pages.
It agrees with finding 3 and says nothing about answers.

### Graphify as it installs itself

Added on 14 December 2026. The arms above gave a session Graphify's MCP server and at most one
sentence about it. `graphify install` does more for an agent: it writes a block of rules into the
project's instructions ("use the graph before your first grep, search or source-file read"), sets
hooks that run before every search and read, and leaves the agent a command line with lookups the
MCP server does not have (`def`, `callers`, `callees`, `outline`, `importers`, `tests`). Three
arms reproduce that, on the same 46 tasks, model, trials and judge.

- **The graph.** The same code graph, re-clustered and with its 7,722 communities named by a
  model (`graphify cluster-only`, Sonnet): 18 minutes, 4.41 million input and 110 thousand output
  tokens, about $15 at $3 and $15 per million. `GRAPH_REPORT.md` is 759 KB and names 2,902 of the
  communities. The document pass was not run: by the trial on one repository it would read 17.6
  million tokens (some $55) for about 3% more nodes.
- **`graph-installed`.** The checkouts, the block of rules word for word in the system prompt,
  and Graphify's `hook-guard` run before every Grep, Read and Glob, with whatever it prints
  given to the model. The sessions have no shell, so a tool runs a `graphify` command for them;
  it passes only the commands that read.
- **`graph-installed-strict`.** The same with `--strict`: the hook refuses the first search or
  read of a session that has not queried the graph, once.
- **`graph-installed-only`.** No code: the block, the command line and the report.

Graphify silences its hooks for half an hour after any query in the project. The sessions share
one folder, so the benchmark keeps that state per session; nothing else of the hooks is changed.
A delivery check confirmed that the block and the hook's reminder reach the model.

| Arm | Sessions | Score | False claims per answer | Fully correct | Cost | Wall time | Queried the graph | Graph commands |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `clones` | 92 | 0.85 | 0.14 | 83% | $0.11 | 26 s | | |
| `graph-installed` | 92 | 0.84 | 0.15 | 82% | $0.11 | 31 s | 20 of 92 | 21 |
| `graph-installed-strict` | 92 | 0.84 | 0.15 | 78% | $0.12 | 47 s | 80 of 92 | 84 |
| `graph-only` | 92 | 0.18 | 0.21 | 3% | $0.11 | 48 s | 92 of 92 | 739 |
| `graph-installed-only` | 92 | 0.14 | 0.26 | 2% | $0.13 | 162 s | 92 of 92 | 984 |
| `kb-only` | 92 | 0.18 | 0.12 | 10% | $0.06 | 15 s | | |
| `kb-graph-only` | 92 | 0.29 | 0.22 | 17% | $0.11 | 49 s | 81 of 92 | 447 |

Paired over the 46 tasks, 95% intervals:

| Comparison | Score | Cost |
| --- | --- | --- |
| `graph-installed` against `clones` | -0.00 [-0.03, +0.03] | x0.97 [x0.92, x1.01] |
| `graph-installed-strict` against `clones` | -0.01 [-0.04, +0.02] | x1.08 [x1.03, x1.14] |
| strict against reminding | -0.00 [-0.04, +0.03] | x1.12 [x1.07, x1.17] |
| `graph-installed` against `kb-code` | +0.00 [-0.03, +0.03] | x0.93 [x0.90, x0.97] |
| `graph-installed-only` against `graph-only` | -0.04 [-0.09, +0.01] | x1.18 [x1.04, x1.35] |
| `graph-installed-only` against `kb-only` | -0.04 [-0.14, +0.05] | x2.29 [x2.03, x2.58] |
| `graph-installed-only` against `kb-graph-only` | -0.16 [-0.25, -0.07] | x1.23 [x1.04, x1.45] |

What was written down before the sessions ran, and what came out:

- *An installed arm changes the conclusion if it beats `clones` by 0.03 or more with an interval
  that excludes zero, or costs x0.85 or less at no worse than -0.02.* Neither. The score moved by
  nothing and the cost by 3%, inside the interval.
- *If reminding gets the graph queried in under a tenth of the sessions and refusing changes the
  score by less than 0.03, the earlier conclusion now covers the installed mode.* Reminding got
  it queried in 22% of the sessions, in 13 of the 46 tasks; refusing in 87%. The score is the
  same in both. A session that queried the graph did so once (21 commands in 20 sessions, 84 in
  80) and then searched and read as the others did: the sessions of `graph-installed` that
  queried scored 0.85 against 0.86 for `clones` on the same tasks, at the same cost.
- *Refusing costs if it adds a tenth to the cost for no gain.* It added 8% against `clones` and
  12% against reminding, some twenty seconds of waiting per session, and no score.
- *The command line replaces "the graph alone equals the wikis alone" if it beats the MCP server
  by 0.06 or more.* It scored 0.04 lower, which is inside the noise, for 18% more and three and
  a half times the wall time: every command loads the 615 MB file again, and a session ran
  eleven. The lookups the MCP server lacks were used (545 of the 984 commands were `outline`,
  `callees`, `callers`, `def`, `importers` or `tests`), so this is what they are worth without
  code to read, not a tool left untouched.

By kind of task the picture without code is the one of the MCP server. Finding where a change
goes stayed the graph's best (0.42, against 0.39 for `graph-only` and 0.05 for `kb-only`);
explaining how one thing works stayed its worst (0.06, against 0.12 and 0.48). Questions about
what a change would break lost the most (0.19 against 0.35), with 2.4 false claims per answer.

Limits of these three arms. The sessions have no shell: a tool stands in for it, which may
make a command slightly more or less likely to be run than `graphify` typed into Bash would be.
One rule is the benchmark's: a Read or Grep of a file in `graphify-out/` other than the report is
refused, because `graph.json` is one line of 615 MB. Graphify's memory of earlier answers and
its wiki export were not part of it, and neither was the document pass. One model, two trials,
one corpus.

### What it means for Atlas

- **Not a replacement for the wikis, and not a search engine for an agent that has the code.**
  Such an agent used neither, and lost nothing. Told by Graphify's own rules and hooks to use the
  graph, and then made to, it used it and gained nothing.
- **Where code may not be read, the graph is the cheapest content there is.** As a code graph it
  costs no model usage to build, and naming its communities (about $15) bought nothing these
  tasks could measure (the wikis of this corpus cost $16 on Sonnet and $111 on Opus), it is rebuilt in
  minutes after a commit, and it added 0.11 to the wikis alone. That is the same gain as writing
  the seven large repositories thoroughly (+0.10), and less than having Opus write the wikis
  (+0.19).
- **Serving the code is worth five times more than either.** `kb-code` scored 0.84 without any
  graph. The graph matters only for a caller that is denied code, and then the answer is still
  0.29.
- **Running Graphify inside Atlas has costs this benchmark met.** A Python program next to a Node
  server; one JSON file of 603 MB that every process loads for about twenty seconds; an HTTP
  server that stopped accepting connections on Windows twice (a socket error in its accept loop),
  which is why the sessions used stdio; tools that take a `project_path` argument and tools that
  call `gh`, both of which must be shut off; a query log written to the home directory unless
  disabled.

### Limits of this addition

- One model for the sessions (Sonnet), two trials, one corpus, Java for the most part.
- The graph is Graphify's code output. Its document pass, its memory of earlier answers and its
  wiki export were not part of any session. The community names, the rules, the hooks and the
  command line were, in the three arms added on 14 December.
- In the five arms of 13 December the sentence that tells a session about the graph is one the
  benchmark wrote. The arms of 14 December use Graphify's own block instead.
- The graph was built over all repositories as one corpus, the wikis one repository at a time
  with system wikis over them.
- The edge audit takes edges inside one repository's product code. Edges across repositories,
  into tests and of the other kinds (imports, references, containment) were not sampled.
- 46 tasks; the categories of the table have 1 to 12 tasks each.

## Graphify's own conditions: ERPNext

Added on 15 December 2026. Two objections were made to the Graphify arms above: Graphify's own
benchmark (`BENCHMARKS.md` in its repository, 5 July 2026) is run on one large repository, not on
many, and with an agent that is cut off after 14 turns. It reports 82.0% of key facts with the
graph against 70.8% without, on six questions about ERPNext, with Claude Opus 4.8 and a grader of
another vendor; the questions, the harness and the commit are not published. This round takes the
corpus and the limit, and asks the questions of this benchmark.

### What was run

- **Corpus.** `frappe/erpnext` at the tag `v16.63.0`, one repository: 3,790 source files by Atlas's
  count, some 660 thousand lines of Python and JavaScript.
- **Tasks.** 84 candidates written and then checked against the code by seven independent agents
  (Opus), which changed 101 of 575 facts and dropped no task. Both models then answered all 84
  from memory: a task either answered at 0.5 or better was dropped, which took 39, the twelve
  about accounting among them. Of the 45 left the 36 with the lowest closed-book score were kept
  (`bench/tasks/erpnext`; the other 48 are in `bench/tasks/erpnext-dropped`). On those 36 Sonnet
  scored 0.09 from memory and Opus 0.11, and no task above 0.33.
- **The step limit.** `--max-calls 14`: at most 14 responses of the model, the answer among them,
  and the prompt of every arm says so. A response may call several tools at once, so this is a
  looser limit than 14 tool calls. A session still calling tools at step 14 is stopped and scored
  on what it had written.
- **Settings.** Sonnet without a limit and with it, two trials each; Opus with it, one trial.
- **Arms.** `clones`; `kb-told` (the wiki over MCP and the sentence to start with it);
  `graph-told` (Graphify's MCP server and the sentence); `graph-installed` (Graphify's rules in
  the system prompt, its hooks before every search and read, its command line, and the graph
  with its communities named). 720 sessions, judged by Opus.
- **The wiki.** Written by Sonnet at the thorough depth: 30 pages, 35 thousand words, 161 of the
  3,790 files opened, every one of the 27 large parts with a page of its own. It was first
  written as an overview ($1.01) and deepened twice ($3.57, $5.16), which left 17 parts without
  a page; it was then generated again at the thorough depth with an emphasis that names those
  parts ($16.15). The sessions were served the last one.
- **The graph.** Graphify's code graph: 38,028 nodes, 105,289 edges, 2,527 communities, built in
  65 seconds without a model. Naming the communities for the installed arm took 4 minutes 38
  seconds and 1.34 million input and 34 thousand output tokens of Sonnet, about $4.50.

### The sessions

| Setting | Arm | Sessions | Score | False per answer | Cost | Model time | Steps | Used its tool | Stopped |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sonnet, no limit | `clones` | 72 | 0.94 | 0.03 | $0.11 | 24 s | 5.9 | | 0 |
| | `kb-told` | 72 | 0.94 | 0.04 | $0.11 | 22 s | 5.6 | 0 of 72 | 0 |
| | `graph-told` | 72 | 0.95 | 0.06 | $0.11 | 24 s | 5.9 | 0 of 72 | 0 |
| | `graph-installed` | 72 | 0.94 | 0.03 | $0.11 | 23 s | 5.5 | 32 of 72 | 0 |
| Sonnet, 14 steps | `clones` | 72 | 0.95 | 0.04 | $0.11 | 23 s | 5.7 | | 0 |
| | `kb-told` | 72 | 0.94 | 0.10 | $0.11 | 23 s | 5.8 | 0 of 72 | 0 |
| | `graph-told` | 72 | 0.95 | 0.07 | $0.10 | 22 s | 5.2 | 0 of 72 | 0 |
| | `graph-installed` | 72 | 0.92 | 0.08 | $0.11 | 22 s | 5.4 | 13 of 72 | 0 |
| Opus, 14 steps | `clones` | 36 | 0.97 | 0.00 | $0.28 | 35 s | 6.9 | | 0 |
| | `kb-told` | 36 | 0.96 | 0.03 | $0.27 | 33 s | 6.5 | 0 of 36 | 0 |
| | `graph-told` | 36 | 0.97 | 0.03 | $0.28 | 34 s | 6.9 | 0 of 36 | 0 |
| | `graph-installed` | 36 | 0.95 | 0.00 | $0.29 | 35 s | 7.4 | 16 of 36 | 1 |

Against `clones`, paired by task, with 95% intervals:

| Arm | Setting | Score | Cost |
| --- | --- | --- | --- |
| `kb-told` | Sonnet, no limit | −0.00 [−0.02, +0.02] | ×0.99 [0.95, 1.03] |
| `kb-told` | Sonnet, 14 steps | −0.02 [−0.04, +0.01] | ×0.99 [0.94, 1.05] |
| `kb-told` | Opus, 14 steps | −0.00 [−0.03, +0.02] | ×0.97 [0.92, 1.02] |
| `graph-told` | Sonnet, no limit | +0.01 [−0.02, +0.03] | ×0.98 [0.94, 1.03] |
| `graph-told` | Sonnet, 14 steps | −0.01 [−0.03, +0.01] | ×0.94 [0.90, 0.99] |
| `graph-told` | Opus, 14 steps | −0.00 [−0.03, +0.02] | ×1.00 [0.96, 1.04] |
| `graph-installed` | Sonnet, no limit | −0.00 [−0.03, +0.02] | ×0.99 [0.94, 1.04] |
| `graph-installed` | Sonnet, 14 steps | −0.03 [−0.05, −0.01] | ×0.98 [0.93, 1.02] |
| `graph-installed` | Opus, 14 steps | −0.02 [−0.08, +0.04] | ×1.02 [0.96, 1.08] |

**1. No arm won a setting.** The readings were written down before the first session
(`bench/README.md`): an arm wins with a score 0.03 higher and an interval that excludes zero, or
with a cost of ×0.85 or less at a score no worse than −0.02. None of the nine comparisons meets
either. By those readings the objection is answered: on one large repository, with or without
the limit, an agent that has the code gained nothing from the graph or from the wiki.

**2. The limit did not bind.** One session of 720 was stopped, and 25 took ten steps or more. A
session with the code answered in six steps on Sonnet and seven on Opus, in a repository of 3,790
source files as in the corpora before. So a limit of 14, as this harness counts steps, is not
what separates an agent with a graph from one without. A harness that counts every tool call as
a turn would bind (these sessions made ten to fourteen file tool calls), and this round did
not run one.

**3. Told to start with the wiki or with the graph, no session did.** 0 of 180 for each, on
both models. It was 0 of 92 for each on Micronaut and 3 of 108 for the wikis on the first
corpus. The questions name a setting, a document type or a behaviour, and one search of the
checkout finds it. The two told arms therefore measure the sentence and the tools being offered,
not the content, and their intervals show how much two runs of the same thing differ.

**4. Graphify installed was queried in a third of the sessions, and the answers were not
better.** 61 of 180 sessions ran a Graphify command (32 and 13 of 72 on Sonnet, 16 of 36 on
Opus), one command each on Sonnet; its hook spoke before 770 searches and reads. The one
interval of the nine that excludes zero is this arm's on Sonnet with the limit, and it is a
loss (−0.03 [−0.05, −0.01]). The other two settings do not repeat it (−0.00, −0.02), and it is
one of nine comparisons, so it is reported and not read as an effect.

### Limits of this addition

- **The answers are near the top of the scale.** `clones` scored 0.94 to 0.97, against 0.85 on
  the earlier corpora. The tasks were chosen so that memory does not answer them, not so that
  the code answers them with difficulty, and a search finds most of them. An arm had 0.03 to
  0.06 of room to gain on score here; it could still have won on cost, and none did. Questions
  where a search is not enough (a behaviour spread over many files that share no word) are what
  a graph is for, and this set has few.
- **Not a reproduction of Graphify's number.** The questions, the judge, the models (Opus 5.5
  and Sonnet 5.5, not Opus 4.8) and the meaning of a turn are this benchmark's. Graphify's six
  questions are not published, and its result on them is neither confirmed nor contradicted.
- One repository, Python; Opus has one trial; the wiki is one generation by Sonnet.
- The report of a run calls `impact` and `cross-flow` tasks "cross-repository", which in a suite
  of one repository is only the name of the group.

## Cost of the benchmark

API-equivalent usage as the harness counts it at list prices; the sessions ran on a subscription.

| What | Model | Amount |
| --- | --- | --- |
| Wikis of the nine repositories and their system wiki | Opus 5.5 | $32.04 |
| First series, 328 sessions | Opus 5.5 | $107.87 |
| First series, 432 sessions | Sonnet 5.5 | $59.54 |
| Wikis of 31 more repositories and two system wikis | Sonnet 5.5 | $16.53 |
| Second series, 252 sessions | Sonnet 5.5 | $41.65 |
| Trial sessions of the harness | Opus 5.5, Sonnet 5.5 | $2.05 |
| Pilot on fastify, 45 sessions | Fable 5.2 | $15.45 |
| **Recorded** | | **$275.13** |

Not recorded by the harness: the judge (about 1,060 short calls to Opus 5.5) and the agents that
wrote, checked and reworded the tasks (Opus 5.5).

The Micronaut addition, recorded the same way:

| What | Model | Amount |
| --- | --- | --- |
| Wikis of 25 repositories and four system wikis, overviews | Sonnet 5.5 | $16.25 |
| Six large repositories deepened, and the system wikis again | Sonnet 5.5 | $12.74 |
| Wikis of 25 repositories and four system wikis, overviews | Opus 5.5 | $111.45 |
| Series that names the repositories, 460 sessions | Sonnet 5.5 | $46.68 |
| Open series, 276 sessions | Sonnet 5.5 | $34.88 |
| The wikis alone on two more sets, 184 sessions | Sonnet 5.5 | $11.77 |
| Audit of the pages: statements and two verifiers | Opus 5.5, Sonnet 5.5 | $83.40 |
| Sessions with the Graphify graph, 460 | Sonnet 5.5 | $51.11 |
| Audit of 370 edges of the graph: two verifiers | Opus 5.5, Sonnet 5.5 | $14.61 |
| Sessions with Graphify installed, 276 | Sonnet 5.5 | $33.48 |
| **Recorded** | | **$416.37** |

Not in it: the judge, the naming of the graph's communities (about $15 by its token count), the
sorting of errors by weight, the 180 closed-book sessions that chose the
tasks (about $10 by their reports), and the thorough wiki of `micronaut-core`, which was written
earlier while the generator was being built.

The ERPNext round, recorded the same way:

| What | Model | Amount |
| --- | --- | --- |
| Wiki of ERPNext: an overview, two deepenings, and the thorough generation that was served | Sonnet 5.5 | $25.90 |
| Closed-book sessions that chose the tasks, 168 | Opus 5.5, Sonnet 5.5 | $10.00 |
| Sessions without a limit, 288 | Sonnet 5.5 | $32.47 |
| Sessions with the limit, 288 | Sonnet 5.5 | $31.22 |
| Sessions with the limit, 144 | Opus 5.5 | $40.41 |
| Trial sessions of the harness, 22 | Sonnet 5.5 | $2.41 |
| **Recorded** | | **$142.41** |

Not in it: the judge, the naming of the graph's communities (about $4.50 by its token count),
and the agents that wrote and checked the tasks.

In the first corpus one session cost $0.38 on Opus and $0.16 on Sonnet with the code, and took 55 and 30 seconds of
model time. A wiki cost $0.89 to $4.73 per repository on Opus (8,700 words on average) and $0.22 to
$0.91 on Sonnet (3,000 words on average, for repositories that are smaller on the whole).

## Limits

- **Questions, not changes.** Every task asks for an explanation. No task changes code, plans a
  migration or reviews a pull request, and none runs for hours.
- **One harness.** Claude Code only, with read-only file tools. An agent with a shell would clone
  and search differently; an agent of another vendor may treat an MCP server differently.
- **One family of models, judge included.** The judge is Claude Opus 5.5, also where it grades
  Opus. Every arm is graded by the same judge, so a bias of the judge is shared by the arms. On the
  pilot the same answers were also graded by Gemini 3.8 Flash: the two judges gave the same verdict
  on 414 of 425 statements.
- **Small repositories.** The largest has 16 thousand lines. A session reads a few files and finds
  what it needs; in a repository a hundred times larger that may not hold. (The Micronaut addition
  has such repositories: it held.)
- **The wikis were generated once, by one model, from the same commits the questions are about.**
  Nothing here measures a stale wiki. (Wikis written by another model: see the Micronaut addition.)
- **The second series is Sonnet only**, and its forty repositories are still few and well named:
  one tool call lists them all, and a name such as `hmpps-audit-api` says what the repository is.
  An organisation with thousands of repositories, or with names that say nothing, is a different
  problem and was not measured.
- **Two generators in one store.** In the second series the nine repositories the questions are
  about have wikis written by Opus, the other 31 by Sonnet, which are about a third as long.
- **Fetching is a local copy.** It takes no time, so an arm that fetches is not charged for cloning.
- **The tasks were written by a model.** They were checked against the code by other agents, not by
  a person who knows the system.
- **Opus has one trial** of most arms, and a second trial of ten tasks in four of them.
- **The MCP tools were always loaded.** A harness that defers MCP tools behind a search step gives
  the wikis one more hurdle, not one fewer.

## Reproducing

`bench/README.md` describes the harness. The suites are `bench/suites/hmpps.json` and
`bench/suites/hmpps-org.json`, the tasks `bench/tasks/hmpps/`; for the second corpus the four
`bench/suites/micronaut*.json` and `bench/tasks/micronaut/`; for ERPNext `bench/suites/erpnext.json`,
`bench/tasks/erpnext/` and the option `--max-calls`. The arms with the Graphify graph and
how the graph is built are in `bench/README.md`; the scripts of the edge audit and of the single
query are in `bench/graphify/`. [README.md](README.md) in this folder
says how to work the tables out again from the records without calling a model.
