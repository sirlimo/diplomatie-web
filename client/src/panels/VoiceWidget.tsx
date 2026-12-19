import { useEffect, useState } from 'react';
import { voice } from '../voice';

/** Fenêtre vocale toujours visible en partie : micro, sourdine et choix des périphériques. */
export function VoiceWidget({ toast }: { toast: (t: string) => void }) {
  const [, force] = useState(0);
  const [open, setOpen] = useState(false);
  const [devs, setDevs] = useState<{ inputs: MediaDeviceInfo[]; outputs: MediaDeviceInfo[] }>({ inputs: [], outputs: [] });
  useEffect(() => {
    const f = () => force((n) => n + 1);
    voice.listeners.add(f);
    const t = setInterval(f, 500); // rafraîchir « à portée de voix »
    return () => { voice.listeners.delete(f); clearInterval(t); };
  }, []);
  const refresh = () => voice.devices().then(setDevs).catch(() => {});
  useEffect(() => {
    if (!open) return;
    refresh();
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh);
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh);
  }, [open, voice.enabled]);

  const near = voice.nearby();
  const label = (d: MediaDeviceInfo, i: number, kind: string) => d.label || `${kind} ${i + 1}`;
  return (
    <div className={`voice-widget ${voice.enabled ? 'live' : ''}`}>
      <div className="voice-row">
        <button className={`vw-btn ${voice.enabled ? 'on' : 'off'}`} title={voice.enabled ? 'Couper mon micro' : 'Ouvrir mon micro'}
          onClick={() => (voice.enabled ? voice.disable() : voice.enable().catch((e) => toast(`Micro indisponible : ${e.message}`)))}>
          {voice.enabled ? '🎙️' : '🔇'}
        </button>
        <button className={`vw-btn ${voice.deafened ? 'off' : ''}`} title={voice.deafened ? 'Réactiver le son' : 'Sourdine (ne plus entendre)'}
          onClick={() => voice.setDeafened(!voice.deafened)}>
          {voice.deafened ? '🔕' : '🎧'}
        </button>
        <div className="vw-status">
          <strong>{voice.enabled ? 'Micro ouvert' : 'Micro coupé'}{voice.deafened ? ' · sourdine' : ''}</strong>
          <span>{near.length ? `À portée : ${near.map((a) => a.name).join(', ')}` : 'Personne à portée de voix'}</span>
        </div>
        <button className="vw-btn small" title="Périphériques audio" onClick={() => setOpen((o) => !o)}>⚙️</button>
      </div>
      {open && (
        <div className="vw-settings">
          <label>Micro
            <select value={voice.micId} onChange={(e) => voice.setMic(e.target.value).catch((er) => toast(`Micro indisponible : ${er.message}`))}>
              <option value="">Par défaut</option>
              {devs.inputs.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{label(d, i, 'Micro')}</option>)}
            </select>
          </label>
          <label>Sortie audio
            {voice.canChooseOutput ? (
              <select value={voice.outId} onChange={(e) => voice.setOutput(e.target.value)}>
                <option value="">Par défaut</option>
                {devs.outputs.filter((d) => d.deviceId && d.deviceId !== 'default').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{label(d, i, 'Sortie')}</option>)}
              </select>
            ) : <em>Ton navigateur ne permet pas de choisir la sortie (essaie Chrome ou Edge).</em>}
          </label>
          {!voice.enabled && !devs.inputs.some((d) => d.label) && <p className="vw-note">Ouvre ton micro une fois pour voir le nom de tes périphériques.</p>}
        </div>
      )}
    </div>
  );
}
