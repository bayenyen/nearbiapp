import { useEffect, useRef, useState } from 'react';

// Tap to start, tap again to finish. Resolves with an audio File.
export default function useVoiceRecorder(onError) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef(null);
  const chunks = useRef([]);

  const release = () => recorder.current?.stream.getTracks().forEach((track) => track.stop());

  useEffect(() => release, []);

  useEffect(() => {
    if (!recording) return undefined;
    setSeconds(0);
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [recording]);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return onError('Voice recording is not supported by this browser.');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } });
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
      const next = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunks.current = [];
      next.ondataavailable = (event) => event.data.size && chunks.current.push(event.data);
      next.start();
      recorder.current = next;
      setRecording(true);
    } catch (err) {
      onError(err.name === 'NotAllowedError' ? 'Allow microphone access to record a voice message.' : 'Could not start recording.');
    }
  };

  // Resolves to null when nothing was captured.
  const stop = () => new Promise((resolve) => {
    const current = recorder.current;
    if (!current || current.state === 'inactive') return resolve(null);
    current.onstop = () => {
      release();
      setRecording(false);
      const type = current.mimeType || 'audio/webm';
      const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
      const blob = new Blob(chunks.current, { type });
      resolve(blob.size ? new File([blob], `voice-${Date.now()}.${extension}`, { type }) : null);
    };
    current.stop();
  });

  return { recording, seconds, start, stop };
}
