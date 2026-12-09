import type { PublicQueueSnapshot } from '../types/queue.types';

export type TvAnnouncementEvent =
  | {
      kind: 'reception';
      flashKey: 'reception';
      stt: string;
    }
  | {
      kind: 'room';
      flashKey: string;
      stt: string;
      patientName: string;
      roomName: string;
    };

export interface TvAnnouncementScope {
  showReception: boolean;
  showRooms: boolean;
  roomCode?: string;
}

export interface TvAnnouncementTracker {
  process: (snapshot: PublicQueueSnapshot, scope: TvAnnouncementScope) => TvAnnouncementEvent[];
}

export function createTvAnnouncementTracker(): TvAnnouncementTracker {
  let seeded = false;
  let lastDate = '';
  const seenReceptionTokens = new Map<string, number>();
  const seenVisitTokens = new Map<string, number>();

  return {
    process(snapshot, scope) {
      if (lastDate && lastDate !== snapshot.date) {
        seenReceptionTokens.clear();
        seenVisitTokens.clear();
      }
      lastDate = snapshot.date;

      const roomCodeFilter = scope.roomCode?.trim().toUpperCase() || '';
      const targetRooms = roomCodeFilter
        ? snapshot.rooms.filter((r) => r.room.code.toUpperCase() === roomCodeFilter)
        : snapshot.rooms;

      if (!seeded) {
        seeded = true;
        if (scope.showReception && snapshot.reception.calling) {
          seenReceptionTokens.set(
            snapshot.reception.calling.id,
            snapshot.reception.calling.announceToken,
          );
        }
        if (scope.showRooms) {
          for (const rq of targetRooms) {
            if (rq.calling && rq.calling.announceToken > 0) {
              seenVisitTokens.set(rq.calling.id, rq.calling.announceToken);
            }
          }
        }
        return [];
      }

      const events: TvAnnouncementEvent[] = [];

      if (scope.showReception && snapshot.reception.calling) {
        const c = snapshot.reception.calling;
        const prevToken = seenReceptionTokens.get(c.id) ?? 0;
        if (c.announceToken > prevToken) {
          seenReceptionTokens.set(c.id, c.announceToken);
          events.push({
            kind: 'reception',
            flashKey: 'reception',
            stt: c.stt,
          });
        }
      }

      if (scope.showRooms) {
        for (const rq of targetRooms) {
          if (rq.calling && rq.calling.announceToken > 0) {
            const v = rq.calling;
            const prevToken = seenVisitTokens.get(v.id) ?? 0;
            if (v.announceToken > prevToken) {
              seenVisitTokens.set(v.id, v.announceToken);
              events.push({
                kind: 'room',
                flashKey: `room:${rq.room.id}`,
                stt: v.stt,
                patientName: v.patientName,
                roomName: rq.room.name,
              });
            }
          }
        }
      }

      return events;
    },
  };
}
