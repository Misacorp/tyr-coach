// What the Worker, the Lambda and the programs here agree on.
export const limits = {
  /** Addresses a day, for one person and for everybody together. */
  each: 50,
  all: 1000,
  /** Bytes of one replay. Real ones have 3 to 9 MB. */
  replay: 20e6,
  /** Bytes of one report. Real ones have 0.18 to 0.35 MB. */
  report: 2e6,
  /** Bytes of all reports. KV is free up to 1 GB, and then refuses more. */
  mine: 300e6,
  ours: 900e6,
  /** How long an address works. The upload must end in this time, so 9 MB
   * need 0.6 Mbit/s. Not longer, because S3 charges for each request with a
   * good address, also for those it refuses. */
  seconds: 120,
  /** Texts a day that one player may write, change or remove, and everybody
   * together. At the worst that is 1.5 MB a day, of the 500 MB in D1. */
  insights: 50,
  allInsights: 500,
  /** Upload links a day that one account may make, and everybody together. */
  links: 10,
  allLinks: 100,
};
/** Why a replay became no report. */
export const reasons = ["different", "no-replay", "no-name", "unreadable"];
