const DIGIT_NAMES: Record<string, string> = {
  '0': 'không',
  '1': 'một',
  '2': 'hai',
  '3': 'ba',
  '4': 'bốn',
  '5': 'năm',
  '6': 'sáu',
  '7': 'bảy',
  '8': 'tám',
  '9': 'chín',
};

const LETTER_NAMES: Record<string, string> = {
  N: 'en',
  G: 'giê',
  H: 'hát',
  T: 'tê',
  M: 'em',
  P: 'pê',
  K: 'ca',
};

export function formatSttForSpeech(stt: string): string {
  return stt
    .trim()
    .split('')
    .map(
      (ch) => DIGIT_NAMES[ch] ?? LETTER_NAMES[ch.toUpperCase()] ?? ch,
    )
    .join(' ');
}

export function buildReceptionAnnouncementText(stt: string): string {
  return `Mời bệnh nhân có số thứ tự ${formatSttForSpeech(stt)} vào quầy tiếp nhận.`;
}

export function buildRoomAnnouncementText(
  stt: string,
  patientName: string,
  roomName: string,
): string {
  return `Mời bệnh nhân số thứ tự ${formatSttForSpeech(stt)}, ${patientName.trim()}, vào ${roomName.trim()}.`;
}

export type PlayOutcome = 'played' | 'blocked' | 'fallback';

export type AnnouncementPlayer = (text: string) => Promise<PlayOutcome>;

export interface AnnouncementQueueController {
  enqueue: (text: string) => void;
  clear: () => void;
  setOnBlocked: (cb: ((blocked: boolean) => void) | null) => void;
}

export function createAnnouncementQueue(
  player: AnnouncementPlayer,
  onBlockedInitial?: (blocked: boolean) => void,
): AnnouncementQueueController {
  const pending: string[] = [];
  let running = false;
  let onBlocked: ((blocked: boolean) => void) | null = onBlockedInitial ?? null;

  async function drain() {
    if (running) return;
    running = true;
    try {
      while (pending.length > 0) {
        const nextText = pending.shift();
        if (!nextText) continue;
        try {
          const outcome = await player(nextText);
          if (outcome === 'blocked') {
            onBlocked?.(true);
          } else {
            onBlocked?.(false);
          }
        } catch {
          // Never stall remaining queued announcements on a single failure
        }
      }
    } finally {
      running = false;
    }
  }

  return {
    enqueue(text: string) {
      const clean = text.trim();
      if (!clean) return;
      if (pending.length >= 20) {
        pending.shift();
      }
      pending.push(clean);
      void drain();
    },
    clear() {
      pending.length = 0;
    },
    setOnBlocked(cb) {
      onBlocked = cb;
    },
  };
}

export async function playFallbackChime(): Promise<void> {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.3);
    });
    await new Promise((resolve) => setTimeout(resolve, 480));
    await ctx.close().catch(() => undefined);
  } catch {
    // ignore Web Audio failure
  }
}

async function speakViaBrowserFallback(text: string): Promise<PlayOutcome> {
  await playFallbackChime();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return 'fallback';
  }

  return new Promise((resolve) => {
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'vi-VN';
      const voices = synth.getVoices();
      const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoice) utterance.voice = viVoice;

      const timer = window.setTimeout(() => resolve('fallback'), 8000);
      utterance.onend = () => {
        window.clearTimeout(timer);
        resolve('fallback');
      };
      utterance.onerror = () => {
        window.clearTimeout(timer);
        resolve('fallback');
      };
      synth.speak(utterance);
    } catch {
      resolve('fallback');
    }
  });
}

export async function playVietnameseAnnouncement(text: string): Promise<PlayOutcome> {
  if (typeof window === 'undefined' || !text.trim()) return 'played';

  const url = `/api/v1/queue/tts?text=${encodeURIComponent(text.trim())}`;

  return new Promise<PlayOutcome>((resolve) => {
    const audio = new Audio(url);
    let settled = false;

    const finish = (outcome: PlayOutcome) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      resolve(outcome);
    };

    const safetyTimer = window.setTimeout(() => {
      audio.pause();
      finish('played');
    }, 15000);

    audio.onended = () => finish('played');
    audio.onerror = () => {
      window.clearTimeout(safetyTimer);
      if (settled) return;
      settled = true;
      void speakViaBrowserFallback(text).then(resolve);
    };

    audio.play().catch((err: unknown) => {
      const errName = (err as { name?: string })?.name;
      if (errName === 'NotAllowedError') {
        finish('blocked');
        return;
      }
      window.clearTimeout(safetyTimer);
      if (settled) return;
      settled = true;
      void speakViaBrowserFallback(text).then(resolve);
    });
  });
}
