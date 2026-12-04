import { CameraLens } from '@mobiguard/shared-types';

export async function openAuthorizedCameraStream(
  lens: CameraLens,
): Promise<MediaStream> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices?.getUserMedia
  ) {
    throw new Error(
      'Este navegador não suporta acesso autorizado à câmara (MediaDevices API).',
    );
  }

  return navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: lens === CameraLens.FRONT ? 'user' : 'environment' },
      width: { ideal: 960 },
      height: { ideal: 720 },
    },
    audio: false,
  });
}

export function captureVideoFrameAsJpeg(
  video: HTMLVideoElement,
  maxWidth = 800,
  quality = 0.78,
): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = vw > maxWidth ? maxWidth / vw : 1;
  const width = Math.round(vw * scale);
  const height = Math.round(vh * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao inicializar canvas para captura.');
  }
  ctx.drawImage(video, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao converter áudio para Data URL.'));
      }
    };
    reader.onerror = () =>
      reject(new Error('Erro na leitura binária do áudio gravado.'));
    reader.readAsDataURL(blob);
  });
}

export function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return (
    candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ??
    'audio/webm'
  );
}

export function startAudibleAlarmSynthesizer(
  durationSeconds = 30,
  onStopped?: () => void,
): { stop: () => void } {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Web Audio API indisponível neste navegador.');
  }

  const ctx = new AudioCtx();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = 880;
  gain.gain.value = 0.12;
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();

  let high = true;
  const pulseTimer = window.setInterval(() => {
    high = !high;
    osc.frequency.setValueAtTime(high ? 960 : 660, ctx.currentTime);
    gain.gain.setValueAtTime(high ? 0.14 : 0.06, ctx.currentTime);
  }, 450);

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(pulseTimer);
    window.clearTimeout(autoStopTimer);
    try {
      osc.stop();
      osc.disconnect();
      gain.disconnect();
      void ctx.close();
    } catch {
      // Ignore audio teardown edge cases
    }
    onStopped?.();
  };

  const autoStopTimer = window.setTimeout(
    stop,
    Math.max(5, Math.min(durationSeconds, 180)) * 1000,
  );

  return { stop };
}
