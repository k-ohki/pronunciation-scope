/** 自分の声を録って聞き返すための録音。音声はブラウザ内だけで扱う */
export const hasRecorder = typeof window !== "undefined" && "MediaRecorder" in window && !!navigator.mediaDevices?.getUserMedia;

export interface Recording { stop(): Promise<string | null> }

let lastUrl: string | null = null;

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mr = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  mr.start();
  return {
    stop: () => new Promise(resolve => {
      if (mr.state === "inactive") { resolve(null); return; }
      mr.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        if (!chunks.length) { resolve(null); return; }
        if (lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }));
        resolve(lastUrl);
      };
      mr.stop();
    }),
  };
}

export function playUrl(url: string): Promise<void> {
  return new Promise(resolve => {
    const a = new Audio(url);
    a.onended = () => resolve(); a.onerror = () => resolve();
    void a.play().catch(() => resolve());
  });
}
