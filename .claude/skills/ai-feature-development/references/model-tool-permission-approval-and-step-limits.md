# Model tools: permission, approval, and step limits

TOOL_RUNS_WITH_RIGHTS_OF_SIGNED_IN_USER — Take the user from the session, never from the model's arguments.
Wrong: give the tool a `userId` argument. A question that contains another id returns that person's data.
Check: no tool has an argument that names the user or team it acts for.

TOOL_ARGUMENTS_CHECKED_LIKE_PUBLIC_REQUEST — The model invents ids and follows orders from texts it reads.
Wrong: put the argument into a query or a shell command. A hostile document runs its own command.
Check: each tool has a schema, an ownership check, and no free-form query, address, or command.

WRITE_SEND_PAY_DELETE_WAIT_FOR_APPROVAL — Show the exact action and its values; in AI SDK 7, use `toolApproval`.
Wrong: let the model send the mail and show a report afterwards. The wrong customer has already read it.
Check: with approval refused, nothing changed and nothing left the system.

APPROVED_ACTION_RUNS_ONCE_WITH_SHOWN_VALUES — Store the proposed values, and run them from there.
Wrong: ask the model again after the approval. It writes other values than the person saw.
Check: the values that ran equal the values on the approval screen, and a second click does nothing.

STEPS_TIME_AND_COST_LIMITED_PER_TASK — For example, `stopWhen: isStepCount(8)`; the number is a starting point.
Wrong: loop until the model says it is done. It calls the same failing tool 200 times.
Check: a tool that always fails ends the task within the limits, with a message to the user.

TOOL_ERROR_SAYS_WHAT_TO_DO_NEXT — The model reads the error and tries again.
Wrong: return "500". It repeats the same call.
Check: each error names the wrong argument and the allowed values, and holds no internal details.

FEW_TOOLS_WITH_DIFFERENT_JOBS_AND_SMALL_RESULTS — Every description and result is paid for in each step.
Wrong: turn each of 60 API routes into a tool. The model picks the wrong one, and long results fill its context.
Check: no two tools could answer the same request, and each result has a size limit.

TOOL_CALLS_LOGGED_WITH_ARGUMENTS_AND_RESULT_SIZE — The final text rarely shows where a task went wrong.
Wrong: log only the answer. A wrong total cannot be traced to the search that returned nothing.
Check: from one task id, you can list every call in order, without personal values in the log.
