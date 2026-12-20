import { MAX_FETCH_BYTES } from '../../../chrome-extension/constraints/agent.constraints.js';

/** A page twice the size the fetch tool reads, served in 64 KB pieces. */
export const pageTwiceMaxFetchBytes = {
  chunkBytes: 64 * 1024,
  totalBytes: MAX_FETCH_BYTES * 2,
};
