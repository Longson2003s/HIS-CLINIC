export interface SnapshotVersionGuard {
  beginPoll: () => number;
  markSseReceived: () => void;
  canApplyPoll: (pollEpoch: number) => boolean;
}

export function createSnapshotVersionGuard(): SnapshotVersionGuard {
  let latestEpoch = 0;

  return {
    beginPoll() {
      latestEpoch += 1;
      return latestEpoch;
    },
    markSseReceived() {
      latestEpoch += 1;
    },
    canApplyPoll(pollEpoch: number) {
      return pollEpoch === latestEpoch;
    },
  };
}
