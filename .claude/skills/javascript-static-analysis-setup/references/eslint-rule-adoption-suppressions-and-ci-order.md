# ESLint rule adoption, suppressions, and CI order

NEW_ESLINT_RULE_AT_ERROR_WITH_BULK_SUPPRESSIONS — Use `--suppress-rule`, and commit `eslint-suppressions.json`.
Wrong: leave a rule at `"warn"`. It is never read.
Check: the file only gets shorter.
Why: a fixed violation makes ESLint exit non-zero until `--prune-suppressions` runs.

AGENT_AFTER_EDIT_HOOK_TSC_AND_TYPED_OXLINT — Keep the noisy rules off, and name the command next to each convention in the agent instructions.
Wrong: give the agent every rule. It fixes style, or learns to ignore the output.
Check: the hook prints nothing on clean code.
Why: together they took about 2.5 seconds on 354,000 lines, and catch invented APIs, invented imports, and floating promises.

CI_FASTEST_FIRST_EACH_STEP_FAILS — Order: oxlint, the async hazard check, `tsc`, ESLint, knip, dependency-cruiser, semgrep, audit.
Wrong: a step only warns. Nobody reads it.
Check: no step only warns.
Why: oxlint takes about 0.1 seconds, and semgrep's registry rules took 38 seconds on webpack.

SHIPPED_CHECKS_COPIED_INTO_PROJECT_SCRIPTS — Run them there by path, because the AST script resolves `acorn` from its own folder.
Wrong: run a check from the skill folder. That script fails, and the folder may be absent on CI runners and in other clones.
Check: CI calls no file in the skill folder.
