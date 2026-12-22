import { registerBlob } from './blobs';
/** Картинки, «голосовое» и «кружок» для засева — нарисованы и записаны прямо в браузере. */
/** Картинки рисуем как SVG в data: — бинарники в статическую сборку тащить незачем. */
export function gradient(from: string, to: string, w = 720, h = 480, label = '') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/>
    </linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>
    ${label ? `<text x="50%" y="50%" fill="#fff" font-family="sans-serif" font-size="${Math.round(w / 18)}" text-anchor="middle" opacity=".75">${label}</text>` : ''}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Нарисованные «снимки» засева: чужие фотографии в открытый репозиторий не кладём. */
export type Scene = 'embankment' | 'mountains' | 'lake' | 'city' | 'desk';

const svgUrl = (body: string, w = 960, h = 640) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 960 640">${body}</svg>`)}`;

const sky = (...stops: string[]) =>
  `<defs><linearGradient id="s" x2="0" y2="1">${stops
    .map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`)
    .join('')}</linearGradient></defs><rect width="960" height="640" fill="url(#s)"/>`;

/** Окна домов: детерминированная россыпь, чтобы картинка не менялась от запуска к запуску. */
const windows = (x: number, y: number, w: number, h: number) => {
  let out = '';
  for (let i = 0; i * 22 + 26 < w; i++) {
    for (let j = 0; j * 30 + 34 < h; j++) {
      if ((i * 7 + j * 5 + x) % 3 !== 0) out += `<rect x="${x + 12 + i * 22}" y="${y + 14 + j * 30}" width="10" height="14" fill="#ffd98a" opacity=".85"/>`;
    }
  }
  return out;
};

export function scene(kind: Scene): string {
  if (kind === 'embankment') {
    return svgUrl(`${sky('#2c3f73', '#b8617a', '#f2a05c', '#f8d08a')}
      <circle cx="610" cy="372" r="46" fill="#fff1c9"/>
      <path d="M0 400h120v-60h70v36h60v-84h50v84h90v-44h80v68h150v-30h110v-58h60v58h90v30h140v40H0z" fill="#3a2f55"/>
      <rect y="420" width="960" height="220" fill="#4a4470"/>
      <g fill="#ffd59a" opacity=".75"><rect x="560" y="432" width="100" height="6" rx="3"/><rect x="530" y="456" width="150" height="6" rx="3"/><rect x="574" y="482" width="84" height="6" rx="3"/><rect x="500" y="512" width="200" height="7" rx="3"/><rect x="556" y="548" width="120" height="7" rx="3"/></g>
      <path d="M0 430Q240 330 480 430T960 430" fill="none" stroke="#241d3a" stroke-width="12"/><path d="M0 432h960" stroke="#241d3a" stroke-width="10"/>`);
  }
  if (kind === 'mountains') {
    return svgUrl(`${sky('#6fa8d6', '#b9d8ea', '#f3ead6')}
      <path d="M0 430 170 210l90 90 150-190 160 210 110-120 280 260v180H0z" fill="#6f86a3"/>
      <path d="m410 110-70 88 42-14 30 34 34-30 46 30zM170 210l-50 64 40-12 26 26 34-28zM680 200l-42 46 34-8 22 22 36-14z" fill="#fff"/>
      <path d="M0 500q200-110 420-30t540-50v220H0z" fill="#4d7a5a"/><path d="M0 570q260-80 520-10t440-30v110H0z" fill="#335c43"/>
      <g fill="#25452f"><path d="m130 590 26-90 26 90zM190 604l20-70 20 70zM770 580l28-96 28 96zM846 596l20-72 20 72z"/></g>`);
  }
  if (kind === 'lake') {
    return svgUrl(`${sky('#89c4d9', '#dcecec')}
      <path d="M0 300 210 150l130 100 170-150 210 170 240-90v180H0z" fill="#8095ad"/><path d="m510 100-58 52 40-8 26 22 40-24zM210 150l-46 34 36-6 24 18 30-16z" fill="#fff"/>
      <rect y="320" width="960" height="210" fill="#2f7f9b"/><g fill="#a9dbe2" opacity=".55"><rect x="90" y="360" width="240" height="5"/><rect x="420" y="392" width="330" height="5"/><rect x="180" y="436" width="200" height="5"/><rect x="580" y="470" width="260" height="5"/></g>
      <path d="M0 520q300-50 960 10v110H0z" fill="#d8bd8a"/><path d="m300 590 70-84 70 84z" fill="#d9663f"/><path d="m370 506 18 84h-36z" fill="#7c2f1e"/>`);
  }
  if (kind === 'city') {
    const houses = [[40, 250, 150], [200, 330, 110], [320, 170, 140], [470, 290, 170], [650, 210, 120], [780, 310, 150]];
    return svgUrl(`${sky('#0e1430', '#2a2a5c', '#6b4a7d')}<circle cx="820" cy="110" r="38" fill="#f4efd9"/>
      ${houses.map(([x, y, w], i) => `<rect x="${x}" y="${y}" width="${w}" height="${640 - y}" fill="${i % 2 ? '#191b3a' : '#141530'}"/>${windows(x, y, w, 560 - y)}`).join('')}
      <rect y="590" width="960" height="50" fill="#0a0b1c"/><g fill="#ffb45c"><circle cx="150" cy="606" r="6"/><circle cx="172" cy="606" r="6"/><circle cx="610" cy="616" r="6"/><circle cx="632" cy="616" r="6"/></g>`);
  }
  return svgUrl(`${sky('#e9dcc6', '#d9c4a2')}<rect y="430" width="960" height="210" fill="#8a5a3b"/>
    <g><rect x="150" y="330" width="330" height="34" rx="4" fill="#b5483a"/><rect x="170" y="296" width="290" height="34" rx="4" fill="#2f6f73"/><rect x="140" y="262" width="310" height="34" rx="4" fill="#e0a43c"/><rect x="160" y="364" width="350" height="66" rx="4" fill="#3c4a72"/></g>
    <path d="M620 330h150v70a50 50 0 0 1-50 50h-50a50 50 0 0 1-50-50z" fill="#fff"/><path d="M770 346h20a26 26 0 0 1 0 56h-20" fill="none" stroke="#fff" stroke-width="14"/>
    <g fill="none" stroke="#fff" stroke-width="6" opacity=".7" stroke-linecap="round"><path d="M670 300q-16-24 0-46t0-46M716 300q-16-24 0-46t0-46"/></g>`);
}

/**
 * «Голосовое» витрины: напетая мелодия из шести нот, собранная в WAV прямо в
 * браузере. Настоящую запись тащить в сборку незачем, а без неё плеер
 * голосовых в витрине было бы нечем показать тому, у кого нет микрофона.
 */
export function hummedVoice(seconds: number): { url: string; wave: string } {
  const rate = 8000;
  const n = Math.floor(rate * seconds);
  const notes = [392, 440, 494, 440, 392, 330];
  const span = seconds / notes.length;
  const view = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string) => [...s].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + n * 2, true); text(8, 'WAVE');
  text(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, n * 2, true);

  const envelope = (t: number) => Math.sin(Math.PI * ((t % span) / span)) ** 0.6;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = notes[Math.min(notes.length - 1, Math.floor(t / span))];
    const s = envelope(t) * 0.3 * (Math.sin(2 * Math.PI * f * t) + 0.35 * Math.sin(4 * Math.PI * f * t));
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true);
  }

  const wave = Array.from({ length: 48 }, (_, i) => Math.round(envelope(((i + 0.5) / 48) * seconds) * 8) + 1)
    .map((d) => Math.min(9, d))
    .join('');
  return { url: registerBlob(new Blob([view], { type: 'audio/wav' })), wave };
}

/**
 * «Кружок» витрины: четыре секунды анимации на холсте, записанные в WebM
 * тем же MediaRecorder, которым пишутся настоящие. Живой камеры у витрины
 * нет, а показать, как «кружок» выглядит и играет, хочется и без неё.
 */
export async function paintedVideoNote(seconds: number): Promise<string | null> {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported('video/webm')) return null;
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 320;
  const g = canvas.getContext('2d');
  if (!g || typeof canvas.captureStream !== 'function') return null;

  const recorder = new MediaRecorder(canvas.captureStream(24), { mimeType: 'video/webm' });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
  const done = new Promise<string>((resolve) => {
    recorder.onstop = () => resolve(registerBlob(new Blob(chunks, { type: 'video/webm' })));
  });

  const start = performance.now();
  const frame = () => {
    const t = (performance.now() - start) / 1000;
    const hue = (200 + t * 40) % 360;
    const grad = g.createLinearGradient(0, 0, 320, 320);
    grad.addColorStop(0, `hsl(${hue} 55% 45%)`);
    grad.addColorStop(1, `hsl(${(hue + 70) % 360} 60% 55%)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 320, 320);
    // Солнце, которое «встаёт» за четыре секунды.
    g.fillStyle = 'rgba(255, 236, 190, 0.9)';
    g.beginPath();
    g.arc(160, 250 - t * 30, 44, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.font = '600 26px sans-serif';
    g.textAlign = 'center';
    g.fillText('привет с набережной', 160, 84);
    if (t < seconds) requestAnimationFrame(frame);
    else recorder.stop();
  };
  recorder.start();
  frame();
  return done;
}
