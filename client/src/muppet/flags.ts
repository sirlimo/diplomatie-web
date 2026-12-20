// Couleurs de fourrure et drapeaux (1901) des sept puissances, dessinés sur un canevas.
import * as THREE from 'three';

export type PowerId = 'AUS' | 'ENG' | 'FRA' | 'GER' | 'ITA' | 'RUS' | 'TUR';
export const POWERS: Record<PowerId, { name: string; fur: string; nose: string; brow: string }> = {
  FRA: { name: 'France', fur: '#1f5cff', nose: '#ff8a1e', brow: '#0b1f5c' },
  ENG: { name: 'Angleterre', fur: '#8a2be8', nose: '#ffcf3a', brow: '#2c0b4d' },
  GER: { name: 'Allemagne', fur: '#ff7400', nose: '#7a2d0b', brow: '#4a1c00' },
  ITA: { name: 'Italie', fur: '#10b53a', nose: '#ff4f6d', brow: '#063d16' },
  AUS: { name: 'Autriche-Hongrie', fur: '#e8162f', nose: '#ffd23a', brow: '#4f0610' },
  RUS: { name: 'Russie', fur: '#00bcd4', nose: '#ff5c8a', brow: '#003b45' },
  TUR: { name: 'Turquie', fur: '#ffc400', nose: '#e5371f', brow: '#5a3a00' },
};

export function drawFlag(p: PowerId) {
  const c = document.createElement('canvas'); c.width = 240; c.height = 160;
  const g = c.getContext('2d')!;
  const vbands = (cols: string[]) => cols.forEach((col, i) => { g.fillStyle = col; g.fillRect((i * 240) / cols.length, 0, 240 / cols.length + 1, 160); });
  const hbands = (cols: string[]) => cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(0, (i * 160) / cols.length, 240, 160 / cols.length + 1); });
  switch (p) {
    case 'FRA': vbands(['#1f3f9a', '#f4f1ea', '#d6232f']); break;
    case 'ITA': vbands(['#1a8f3a', '#f4f1ea', '#d6232f']);
      g.fillStyle = '#c8202b'; g.fillRect(100, 55, 40, 50); g.fillStyle = '#fff'; g.fillRect(115, 60, 10, 40); g.fillRect(105, 75, 30, 10); break;
    case 'GER': hbands(['#141414', '#f4f1ea', '#d6232f']); break;
    case 'RUS': hbands(['#f4f1ea', '#1f4fb0', '#d6232f']); break;
    case 'AUS': hbands(['#d6232f', '#f4f1ea', '#d6232f']); break;
    case 'TUR':
      g.fillStyle = '#d6232f'; g.fillRect(0, 0, 240, 160);
      g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(100, 80, 44, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#d6232f'; g.beginPath(); g.arc(114, 80, 36, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f4f1ea'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 22; g.lineTo(160 + Math.cos(a) * r, 80 + Math.sin(a) * r); }
      g.fill(); break;
    case 'ENG':
      g.fillStyle = '#1f2f7a'; g.fillRect(0, 0, 240, 160);
      g.lineCap = 'butt';
      g.strokeStyle = '#f4f1ea'; g.lineWidth = 30; g.beginPath(); g.moveTo(0, 0); g.lineTo(240, 160); g.moveTo(240, 0); g.lineTo(0, 160); g.stroke();
      g.strokeStyle = '#d6232f'; g.lineWidth = 10; g.stroke();
      g.fillStyle = '#f4f1ea'; g.fillRect(95, 0, 50, 160); g.fillRect(0, 55, 240, 50);
      g.fillStyle = '#d6232f'; g.fillRect(105, 0, 30, 160); g.fillRect(0, 65, 240, 30); break;
  }
  // bord cousu, façon feutre
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 8; g.strokeRect(0, 0, 240, 160);
  g.setLineDash([7, 6]); g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2; g.strokeRect(9, 9, 222, 142);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
