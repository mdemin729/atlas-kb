import { parentPort } from "node:worker_threads";

// Runs in a worker thread, started by file-tools.ts. It does one thing: say which of a list of
// texts match a regular expression. The pattern comes from a model and the texts from a repository,
// and a JavaScript regular expression can take exponential time, so the matching happens here,
// where it holds up nothing else and can be stopped by ending the thread.

export interface MatchRequest {
  source: string;
  flags: string;
  texts: string[];
  /** Stop after this many matches. */
  max: number;
}

/** The indexes of the texts that match, in order. */
export type MatchReply = number[];

parentPort?.on("message", (request: MatchRequest) => {
  const expression = new RegExp(request.source, request.flags);
  const indexes: MatchReply = [];
  for (let i = 0; i < request.texts.length && indexes.length < request.max; i++) {
    if (expression.test(request.texts[i])) indexes.push(i);
  }
  parentPort?.postMessage(indexes);
});
