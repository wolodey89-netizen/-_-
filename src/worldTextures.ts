import * as THREE from 'three';

export interface BudgetBoardState {
  budgetPct: number;
  status: 'healthy' | 'warning' | 'overrun';
  headline: string;
  subline: string;
}

export interface LabBoardState {
  temp: number;
  mpa: number;
  compaction: number;
  passed: boolean;
}

export function createBudgetBoard(): {
  texture: THREE.CanvasTexture;
  update: (state: BudgetBoardState) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update = (state: BudgetBoardState) => {
    ctx.fillStyle = '#0c1c30';
    ctx.fillRect(0, 0, 512, 256);

    const accent =
      state.status === 'overrun' ? '#f43f5e' : state.status === 'warning' ? '#f59e0b' : '#10b981';

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 240);

    // Header bar
    ctx.fillStyle = '#163050';
    ctx.fillRect(14, 14, 484, 52);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('ШТАБ СТРОЙКИ • БЮДЖЕТ', 28, 48);

    // Status pill
    ctx.fillStyle = accent;
    ctx.fillRect(346, 22, 138, 36);
    ctx.fillStyle = '#08121e';
    ctx.font = 'bold 18px sans-serif';
    const badgeText =
      state.status === 'overrun' ? 'ПЕРЕРАСХОД' : state.status === 'warning' ? 'ВНИМАНИЕ' : 'В НОРМЕ';
    ctx.fillText(badgeText, 356, 46);

    // Headline & metric
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(state.headline, 28, 114);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px sans-serif';
    ctx.fillText(state.subline, 28, 150);

    // Progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(28, 178, 456, 28);
    const fillW = Math.max(12, Math.min(456, Math.round((state.budgetPct / 100) * 456)));
    ctx.fillStyle = accent;
    ctx.fillRect(28, 178, fillW, 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`Ресурс бюджета: ${Math.round(state.budgetPct)}%`, 28, 232);

    texture.needsUpdate = true;
  };

  update({
    budgetPct: 75,
    status: 'healthy',
    headline: 'План: 100 млн ₽',
    subline: 'Поставки идут по графику',
  });

  return { texture, update };
}

export function createLabBoard(): {
  texture: THREE.CanvasTexture;
  update: (state: LabBoardState) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update = (state: LabBoardState) => {
    ctx.fillStyle = '#0d1f36';
    ctx.fillRect(0, 0, 512, 256);

    const accent = state.passed ? '#10b981' : '#38bdf8';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#153254';
    ctx.fillRect(14, 14, 484, 50);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('ЛАБОРАТОРИЯ КОНТРОЛЯ ГОСТ', 28, 47);

    const tOk = state.temp >= 140 && state.temp <= 160;
    const mOk = state.mpa >= 35;
    const cOk = state.compaction >= 98;

    const drawRow = (y: number, label: string, val: string, ok: boolean) => {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(label, 28, y);
      ctx.fillStyle = ok ? '#34d399' : '#fb7185';
      ctx.fillText(`${val} ${ok ? '✓' : '⚠'}`, 310, y);
    };

    drawRow(104, 'Асфальт t°:', `${state.temp} °C`, tOk);
    drawRow(144, 'Бетон МПа:', `${state.mpa} МПа`, mOk);
    drawRow(184, 'Уплотнение:', `${state.compaction}%`, cOk);

    ctx.fillStyle = state.passed ? '#10b981' : tOk && mOk && cOk ? '#fbbf24' : '#f43f5e';
    ctx.fillRect(28, 202, 456, 34);
    ctx.fillStyle = '#08121e';
    ctx.font = 'bold 19px sans-serif';
    const verdict = state.passed
      ? 'РЕЗУЛЬТАТ: ПРОБА ПРИНЯТА ПО ГОСТ'
      : tOk && mOk && cOk
        ? 'ГОТОВО К ТЕСТУ В ЛАБОРАТОРИИ'
        : 'ОТКЛОНЕНИЕ ОТ НОРМ ГОСТ';
    ctx.fillText(verdict, 42, 226);

    texture.needsUpdate = true;
  };

  update({ temp: 115, mpa: 28, compaction: 92, passed: false });
  return { texture, update };
}

export interface InsuranceBoardState {
  coveragePct: number;
  status: 'uninsured' | 'claim' | 'protected';
  headline: string;
  subline: string;
}

export function createInsuranceBoard(): {
  texture: THREE.CanvasTexture;
  update: (state: InsuranceBoardState) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update = (state: InsuranceBoardState) => {
    ctx.fillStyle = '#0c1c30';
    ctx.fillRect(0, 0, 512, 256);

    const accent =
      state.status === 'claim' ? '#f43f5e' : state.status === 'uninsured' ? '#f59e0b' : '#10b981';

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.fillStyle = '#163050';
    ctx.fillRect(14, 14, 484, 52);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('СТРАХОВОЙ МОНИТОРИНГ 38.02.02', 24, 48);

    ctx.fillStyle = accent;
    ctx.fillRect(360, 22, 126, 36);
    ctx.fillStyle = '#08121e';
    ctx.font = 'bold 17px sans-serif';
    const badge =
      state.status === 'claim' ? 'ИНЦИДЕНТ' : state.status === 'uninsured' ? 'РИСК' : 'ЗАЩИТА';
    ctx.fillText(badge, 376, 46);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 25px sans-serif';
    ctx.fillText(state.headline, 26, 114);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '19px sans-serif';
    ctx.fillText(state.subline, 26, 150);

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(26, 178, 460, 28);
    const fillW = Math.max(12, Math.min(460, Math.round((state.coveragePct / 100) * 460)));
    ctx.fillStyle = accent;
    ctx.fillRect(26, 178, fillW, 28);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`Защита рисков объекта: ${Math.round(state.coveragePct)}%`, 26, 232);

    texture.needsUpdate = true;
  };

  update({
    coveragePct: 25,
    status: 'uninsured',
    headline: 'Оценка рисков СМР',
    subline: 'Проверьте 4 опасные зоны объекта',
  });

  return { texture, update };
}

