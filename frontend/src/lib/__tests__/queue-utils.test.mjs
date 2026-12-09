import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReceptionAnnouncementText,
  buildRoomAnnouncementText,
  createAnnouncementQueue,
  formatSttForSpeech,
} from '../queue-speech.ts';
import { resolveQrOrigin } from '../queue-qr-origin.ts';
import { createSnapshotVersionGuard } from '../queue-snapshot-guard.ts';

test('formats Vietnamese STT digits and letters cleanly', () => {
  assert.equal(formatSttForSpeech('001'), 'không không một');
  assert.equal(formatSttForSpeech('01'), 'không một');
  assert.equal(formatSttForSpeech('105'), 'một không năm');
});

test('builds exact reception and consultation room Vietnamese announcements', () => {
  assert.equal(
    buildReceptionAnnouncementText('001'),
    'Mời bệnh nhân có số thứ tự không không một vào quầy tiếp nhận.',
  );
  assert.equal(
    buildRoomAnnouncementText('01', 'Nguyễn Văn A', 'Phòng Khám Mắt 01'),
    'Mời bệnh nhân số thứ tự không một, Nguyễn Văn A, vào Phòng Khám Mắt 01.',
  );
});

test('AnnouncementQueue plays enqueued items strictly sequentially in FIFO order without overlap', async () => {
  const events = [];

  const queue = createAnnouncementQueue(async (text) => {
    events.push(`start:${text}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
    events.push(`end:${text}`);
    return 'played';
  });

  queue.enqueue('first');
  queue.enqueue('second');

  await new Promise((resolve) => setTimeout(resolve, 90));
  assert.deepEqual(events, ['start:first', 'end:first', 'start:second', 'end:second']);
});

test('AnnouncementQueue continues to next item when a player fails or falls back', async () => {
  const events = [];
  let blockedState = false;

  const queue = createAnnouncementQueue(
    async (text) => {
      events.push(`try:${text}`);
      if (text === 'bad') {
        throw new Error('TTS 502');
      }
      return 'played';
    },
    (blocked) => {
      blockedState = blocked;
    },
  );

  queue.enqueue('bad');
  queue.enqueue('good');

  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(events, ['try:bad', 'try:good']);
  assert.equal(blockedState, false);
});

test('resolveQrOrigin rejects unsafe protocols and normalizes valid http/https origins', () => {
  assert.equal(
    resolveQrOrigin({
      queryOrigin: 'javascript:alert(1)',
      forwardedProto: 'https',
      forwardedHost: 'clinic.example.com',
      fallbackOrigin: 'http://localhost:3001',
    }),
    'https://clinic.example.com',
  );

  assert.equal(
    resolveQrOrigin({
      queryOrigin: 'https://my-clinic.trycloudflare.com/some/path?x=1',
      fallbackOrigin: 'http://localhost:3001',
    }),
    'https://my-clinic.trycloudflare.com',
  );

  assert.equal(
    resolveQrOrigin({
      envOrigin: 'http://192.168.1.50:3001/',
      host: 'localhost:3001',
      fallbackOrigin: 'http://localhost:3001',
    }),
    'http://192.168.1.50:3001',
  );
});

test('createSnapshotVersionGuard drops stale in-flight poll responses when a newer SSE frame already arrived', () => {
  const guard = createSnapshotVersionGuard();
  const pollTicket1 = guard.beginPoll();
  // Newer SSE event arrives while pollTicket1 is still in flight
  guard.markSseReceived();
  assert.equal(guard.canApplyPoll(pollTicket1), false);

  // Subsequent poll started after SSE is allowed if no newer SSE arrives
  const pollTicket2 = guard.beginPoll();
  assert.equal(guard.canApplyPoll(pollTicket2), true);
});
