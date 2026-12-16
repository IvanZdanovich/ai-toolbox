// Cross-functional code-writing boundaries, read by the rules under
// dev/reqs/rules rather than hardcoded in any lint config.

// Above this a file is split before its logic is edited (COMPLEXITY_PRECHECK).
export const MAX_FILE_LINES = 400;

// Files the max-lines rule is enforced in: all the extension ships.
export const MAX_FILE_LINES_SCOPE = ['chrome-extension/**/*.js'];
