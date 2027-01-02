# AI SDK 7: chat, streaming, stop, and saved messages

AI_SDK_VERSION_READ_BEFORE_WRITING_CALLS — Version 7 renamed `system` to `instructions`, `onFinish` to `onEnd`, and `stepCountIs` to `isStepCount`.
Wrong: write calls from memory. Old names are deprecated or gone, and examples on the web mix three versions.
Check: read `ai` in `package.json`, and the type check passes without deprecation notes.

STREAMTEXT_GETS_REQUEST_ABORT_SIGNAL — Pass `abortSignal: req.signal`, and save the partial text in `onAbort`.
Wrong: call only `stop()` from `useChat`. The browser stops, and the model keeps writing at your cost.
Check: the server log shows the abort, and the partial text is still there after a reload.

STOP_OR_RESUMABLE_STREAM_NOT_BOTH — The AI SDK documentation says that aborting breaks stream resumption.
Wrong: turn on `resume: true` and keep the stop button. A stopped answer cannot be resumed cleanly.
Check: the code uses one of the two.

CHAT_HISTORY_LOADED_FROM_DATABASE_ONLY_NEW_MESSAGE_ACCEPTED — The browser can send any history it likes.
Wrong: pass `messages` from the request to the model. A user adds a false tool result that says "refund approved".
Check: the server takes the chat id and the last message, and checks that the chat belongs to the user.

SAVED_UI_MESSAGES_VALIDATED_BEFORE_REUSE — `validateUIMessages` checks old messages against today's tools and data types.
Wrong: load a chat from last month after a tool changed. The page or the call fails for old chats only.
Check: one chat saved before the change opens after it.

SEND_BUTTON_FOLLOWS_STATUS_AND_ERROR_OFFERS_RETRY — `status` is `submitted`, `streaming`, `ready`, or `error`.
Wrong: clear the input and show nothing on an error. The user's long question is lost.
Check: cut the network during an answer, and the question stays with a retry button.

STREAMED_MARKDOWN_RENDERED_SAFELY_AND_WITHOUT_JUMPS — Model text is untrusted, and half a table is not yet a table.
Wrong: put it into the page as HTML. An image address in the answer sends private text to a stranger.
Check: HTML in the answer shows as text, and images load only from your own hosts.

SCREEN_READER_HEARS_FINISHED_SENTENCES — Announce the start and the finished answer in a polite live region.
Wrong: make the whole streaming area live. The reader repeats fragments with every new word.
Check: with a screen reader on, one answer gives two announcements: the start, and the finished text.
