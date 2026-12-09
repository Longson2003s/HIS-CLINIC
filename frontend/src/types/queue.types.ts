export type PublicReceptionTicketStatus = 'WAITING' | 'CALLING' | 'DONE' | 'SKIPPED';

export type ReceptionQueueAction = 'next' | 'call' | 'recall' | 'skip' | 'complete' | 'reset';

export interface PublicReceptionTicket {
  id: string;
  stt: string;
  status: PublicReceptionTicketStatus;
  createdAt: string;
  calledAt: string | null;
  announceToken: number;
}

export interface PublicRoomVisit {
  id: string;
  queueNumber: number;
  stt: string;
  patientName: string;
  status: 'WAITING_FOR_DOCTOR' | 'IN_CONSULTATION';
  calledAt: string | null;
  announceToken: number;
}

export interface PublicRoomQueue {
  room: {
    id: string;
    code: string;
    name: string;
    department: string;
  };
  calling: PublicRoomVisit | null;
  waiting: PublicRoomVisit[];
  waitingClsCount: number;
  counts: {
    waiting: number;
    inConsultation: number;
    waitingCls: number;
  };
}

export interface PublicQueueSnapshot {
  date: string;
  clinic: {
    name: string;
    subtitle: string;
  };
  reception: {
    calling: PublicReceptionTicket | null;
    waiting: PublicReceptionTicket[];
    recent: PublicReceptionTicket[];
    counts: {
      waiting: number;
      calling: number;
      done: number;
    };
  };
  rooms: PublicRoomQueue[];
}
