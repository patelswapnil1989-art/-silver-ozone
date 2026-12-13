import { jsPDF } from 'jspdf';
import { AppState } from '../types';
import { calc, getMonthAmt, Lb, mname, mnameG, todayStr, tot } from './maintenance';

export async function ensureGujaratiFonts(): Promise<void> {
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all([
        document.fonts.load('16px "Noto Sans Gujarati"'),
        document.fonts.load('700 16px "Noto Sans Gujarati"'),
      ]);
    }
  } catch {
    // Font fallback handled gracefully
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function pdfFileName(S: AppState, month: string): string {
  const safeSoc = (S.set.society || 'E_Block').replace(/\W+/g, '_');
  return `${safeSoc}_${month}.pdf`;
}

function buildPdfEn(S: AppState, month: string): Blob {
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const monthlyAmt = getMonthAmt(S, month);
  const T = tot(S, month, monthlyAmt);

  d.setFontSize(18);
  d.text(`${S.set.society} - Maintenance Report`, 105, 16, { align: 'center' });
  d.setFontSize(10);
  d.text(
    `${mname(month)}  |  Monthly: Rs.${monthlyAmt}  |  Collector: ${S.set.col || '-'}`,
    105,
    23,
    { align: 'center' }
  );

  S.flats.forEach((f, i) => {
    const c = calc(S, f, month, monthlyAmt);
    const x = 10.5 + (i % 4) * 48;
    const y = 30 + Math.floor(i / 4) * 44;
    const col: [number, number, number] =
      c.st === 'a'
        ? [237, 233, 254]
        : c.st === 'p'
          ? [220, 252, 231]
          : c.st === 'h'
            ? [254, 243, 199]
            : [254, 226, 226];
    d.setFillColor(col[0], col[1], col[2]);
    d.setDrawColor(120);
    d.roundedRect(x, y, 45, 41, 2, 2, 'FD');

    d.setTextColor(20);
    d.setFontSize(13);
    d.setFont('helvetica', 'bold');
    d.text(f.no, x + 22.5, y + 7, { align: 'center' });

    d.setFont('helvetica', 'normal');
    d.setFontSize(6.5);
    const displayNm = f.name.trim() || 'Resident';
    const nameLines = d.splitTextToSize(displayNm, 41).slice(0, 2);
    d.text(nameLines, x + 22.5, y + 12, { align: 'center' });

    d.text(
      f.type === 'Rented' ? `Rented${f.tn ? `: ${f.tn}` : ''}` : 'Owner',
      x + 22.5,
      y + 19,
      { align: 'center', maxWidth: 41 }
    );

    d.setFontSize(8);
    d.text(`Paid: Rs.${c.paid}`, x + 22.5, y + 25, { align: 'center' });
    d.text(c.adv ? `Advance: Rs.${c.adv}` : `Due: Rs.${c.due}`, x + 22.5, y + 30, {
      align: 'center',
    });

    if (c.extra || c.pen) {
      d.text(
        `${c.extra ? `Extra: Rs.${c.extra}  ` : ''}${c.pen ? `Penalty: Rs.${c.pen}` : ''}`,
        x + 22.5,
        y + 35,
        { align: 'center' }
      );
    }

    const lastRemark = f.pays.filter((p) => p.month === month && p.remark).pop();
    if (lastRemark) {
      d.setFontSize(6);
      const remLine = d.splitTextToSize(lastRemark.remark, 41).slice(0, 1);
      d.text(remLine, x + 22.5, y + 39, { align: 'center' });
    }
  });

  d.setFontSize(10);
  const gridRows = Math.max(1, Math.ceil(S.flats.length / 4));
  const sy = Math.min(265, Math.max(210, 34 + gridRows * 44));
  d.text(
    `Collected: Rs.${T.paid}   Extra fund: Rs.${T.extra}   Penalty: Rs.${T.pen}   Pending: Rs.${T.due}   Advance held: Rs.${T.adv}`,
    10.5,
    sy
  );
  d.text(
    `Expenses: Rs.${T.exp}   Balance in hand: Rs.${T.bal}   Flats paid: ${T.np}/${S.flats.length}`,
    10.5,
    sy + 7
  );
  d.text(
    'Green = paid   Yellow = partial   Red = unpaid   Purple = advance',
    10.5,
    sy + 14
  );

  // Page 2: Flat-wise table & Expenses
  d.addPage();
  d.setFontSize(14);
  d.text(`Flat-wise details - ${mname(month)}`, 10.5, 15);
  d.setFontSize(8);
  const cx = [10.5, 26, 66, 84, 108, 128, 146, 164];
  const hd = ['Flat', 'Name', 'Type', 'Penalty', 'Paid', 'Extra', 'Due/Adv', 'Remark'];
  d.setFont('helvetica', 'bold');
  hd.forEach((h, k) => d.text(h, cx[k], 24));
  d.setFont('helvetica', 'normal');

  S.flats.forEach((f, i) => {
    const c = calc(S, f, month, monthlyAmt);
    const yy = 31 + i * 8.5;
    const r = f.pays
      .filter((p) => p.month === month && p.remark)
      .map((p) => p.remark)
      .join('; ');
    const row = [
      f.no,
      (f.name.trim() || '-').slice(0, 26),
      f.type,
      `Rs.${c.pen}`,
      `Rs.${c.paid}`,
      `Rs.${c.extra}`,
      c.adv ? `+Rs.${c.adv}` : `Rs.${c.due}`,
      r.slice(0, 26),
    ];
    row.forEach((v, k) => d.text(String(v), cx[k], yy));
    d.setDrawColor(210);
    d.line(10, yy + 2.5, 200, yy + 2.5);
  });

  const ey = 31 + S.flats.length * 8.5 + 8;
  d.setFont('helvetica', 'bold');
  d.setFontSize(10);
  d.text('Expenses', 10.5, ey);
  d.setFont('helvetica', 'normal');
  d.setFontSize(9);
  const ex = S.exp.filter((e) => e.month === month);
  if (!ex.length) d.text('None', 10.5, ey + 6);
  ex.slice(0, 10).forEach((e, k) => {
    d.text(`${e.title}  -  Rs.${e.amt}`, 10.5, ey + 6 + k * 5.5);
  });

  d.setFont('helvetica', 'bold');
  d.text(
    `Total collected Rs.${T.paid + T.extra + T.pen}  -  Expenses Rs.${T.exp}  =  Balance Rs.${T.bal}`,
    10.5,
    285
  );

  return d.output('blob');
}

function buildPdfGujarati(S: AppState, month: string): Blob {
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  const monthlyAmt = getMonthAmt(S, month);
  const T = tot(S, month, monthlyAmt);
  const W = 1588;
  const s = W / 210;
  const FF = '"Noto Sans Gujarati","Shruti","Nirmala UI",sans-serif';

  const makePage = (draw: (x: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = Math.round(297 * s);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(s, s);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 210, 297);
    ctx.textBaseline = 'middle';
    draw(ctx);
    return canvas;
  };

  const tx = (
    x: CanvasRenderingContext2D,
    t: string,
    px: number,
    py: number,
    sz: number,
    al: CanvasTextAlign = 'left',
    bold = false,
    mw?: number
  ) => {
    x.font = `${bold ? 'bold ' : ''}${sz}px ${FF}`;
    x.textAlign = al;
    x.fillStyle = '#111111';
    x.fillText(String(t), px, py, mw);
  };

  const mn = S.set.lang === 'gu' ? mnameG(month) : `${mname(month)} / ${mnameG(month)}`;

  const p1 = makePage((x) => {
    tx(x, `${S.set.society} - ${Lb(S, 'rep')}`, 105, 10, 6, 'center', true, 190);
    tx(
      x,
      `${mn}  |  ${Lb(S, 'mon')}: Rs.${monthlyAmt}  |  ${Lb(S, 'col')}: ${S.set.col || '-'}`,
      105,
      17,
      3.6,
      'center',
      false,
      190
    );

    S.flats.forEach((f, i) => {
      const c = calc(S, f, month, monthlyAmt);
      const bx = 10.5 + (i % 4) * 48;
      const by = 24 + Math.floor(i / 4) * 45;
      x.fillStyle =
        c.st === 'a'
          ? '#ede9fe'
          : c.st === 'p'
            ? '#dcfce7'
            : c.st === 'h'
              ? '#fef3c7'
              : '#fee2e2';
      x.strokeStyle =
        c.st === 'a'
          ? '#7c3aed'
          : c.st === 'p'
            ? '#16a34a'
            : c.st === 'h'
              ? '#d97706'
              : '#dc2626';
      x.lineWidth = 0.4;
      x.fillRect(bx, by, 45, 42);
      x.strokeRect(bx, by, 45, 42);

      tx(x, f.no, bx + 22.5, by + 5, 4.8, 'center', true);
      tx(x, f.name.trim() || 'Resident', bx + 22.5, by + 10.5, 2.5, 'center', false, 42);
      tx(
        x,
        f.type === 'Rented'
          ? Lb(S, 'rent') + (f.tn ? `: ${f.tn}` : '')
          : Lb(S, 'own'),
        bx + 22.5,
        by + 15.5,
        2.4,
        'center',
        false,
        42
      );
      tx(x, `${Lb(S, 'paid')}: Rs.${c.paid}`, bx + 22.5, by + 22, 3, 'center', true, 42);
      tx(
        x,
        c.adv ? `${Lb(S, 'adv')}: Rs.${c.adv}` : `${Lb(S, 'due')}: Rs.${c.due}`,
        bx + 22.5,
        by + 27.5,
        3,
        'center',
        false,
        42
      );
      if (c.extra || c.pen) {
        tx(
          x,
          `${c.extra ? `${Lb(S, 'ext')}: Rs.${c.extra}  ` : ''}${c.pen ? `${Lb(S, 'pen')}: Rs.${c.pen}` : ''}`,
          bx + 22.5,
          by + 32.5,
          2.6,
          'center',
          false,
          42
        );
      }
      const l = f.pays.filter((p) => p.month === month && p.remark).pop();
      if (l) tx(x, l.remark, bx + 22.5, by + 38.5, 2.4, 'center', false, 42);
    });

    const gRows = Math.max(1, Math.ceil(S.flats.length / 4));
    const gSy = Math.min(265, Math.max(210, 30 + gRows * 45));
    tx(
      x,
      `${Lb(S, 'cl')}: Rs.${T.paid}   ${Lb(S, 'ef')}: Rs.${T.extra}   ${Lb(S, 'pen')}: Rs.${T.pen}   ${Lb(S, 'due')}: Rs.${T.due}   ${Lb(S, 'ah')}: Rs.${T.adv}`,
      10.5,
      gSy,
      3.3,
      'left',
      false,
      190
    );
    tx(
      x,
      `${Lb(S, 'exp')}: Rs.${T.exp}   ${Lb(S, 'bal')}: Rs.${T.bal}   ${Lb(S, 'fl')}: ${T.np}/${S.flats.length}`,
      10.5,
      gSy + 7,
      3.3,
      'left',
      true,
      190
    );
    tx(x, Lb(S, 'leg'), 10.5, gSy + 14, 3, 'left', false, 190);
  });

  const p2 = makePage((x) => {
    tx(x, `${Lb(S, 'det')} - ${mn}`, 10.5, 12, 4.6, 'left', true, 190);
    const cx = [10.5, 26, 66, 84, 108, 128, 146, 166];
    const hd = ['flat', 'name', 'type', 'pen', 'paid', 'ext', 'due', 'rem'];
    const wd = [14, 38, 16, 22, 19, 17, 19, 34];
    hd.forEach((h, k) => tx(x, Lb(S, h), cx[k], 22, 2.6, 'left', true, wd[k]));

    S.flats.forEach((f, i) => {
      const c = calc(S, f, month, monthlyAmt);
      const yy = 30 + i * 8.5;
      const r = f.pays
        .filter((p) => p.month === month && p.remark)
        .map((p) => p.remark)
        .join('; ');
      const row = [
        f.no,
        f.name.trim() || '-',
        f.type === 'Rented' ? Lb(S, 'rent') : Lb(S, 'own'),
        `Rs.${c.pen}`,
        `Rs.${c.paid}`,
        `Rs.${c.extra}`,
        c.adv ? `+Rs.${c.adv}` : `Rs.${c.due}`,
        r,
      ];
      row.forEach((v, k) => tx(x, v, cx[k], yy, 2.7, 'left', false, wd[k]));
      x.strokeStyle = '#cccccc';
      x.lineWidth = 0.2;
      x.beginPath();
      x.moveTo(10, yy + 4);
      x.lineTo(200, yy + 4);
      x.stroke();
    });

    const ey = 30 + S.flats.length * 8.5 + 6;
    tx(x, Lb(S, 'exp'), 10.5, ey, 3.6, 'left', true);
    const ex = S.exp.filter((e) => e.month === month);
    if (!ex.length) tx(x, Lb(S, 'none'), 10.5, ey + 6, 3);
    ex.slice(0, 10).forEach((e, k) => {
      tx(x, `${e.title}  -  Rs.${e.amt}`, 10.5, ey + 6 + k * 5.5, 3, 'left', false, 190);
    });
    tx(
      x,
      `${Lb(S, 'cl')} Rs.${T.paid + T.extra + T.pen}  -  ${Lb(S, 'exp')} Rs.${T.exp}  =  ${Lb(S, 'bal')} Rs.${T.bal}`,
      10.5,
      285,
      3.4,
      'left',
      true,
      190
    );
  });

  d.addImage(p1.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
  d.addPage();
  d.addImage(p2.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
  return d.output('blob');
}

export async function generateMonthPdfBlob(S: AppState, month: string): Promise<Blob> {
  await ensureGujaratiFonts();
  return S.set.lang === 'gu' || S.set.lang === 'both'
    ? buildPdfGujarati(S, month)
    : buildPdfEn(S, month);
}

export async function exportMonthPdf(
  S: AppState,
  month: string,
  share: boolean,
  onToast: (msg: string) => void
): Promise<void> {
  if (S.flats.length === 0) {
    onToast('Add flats first to export PDF');
    return;
  }
  const blob = await generateMonthPdfBlob(S, month);
  const fn = pdfFileName(S, month);
  if (share) {
    const file = new File([blob], fn, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: `${S.set.society} Maintenance`,
          text: `${S.set.society} maintenance report – ${mname(month)}`,
        });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
      }
    }
  }
  downloadBlob(blob, fn);
  onToast('PDF downloaded');
}

export function buildBackupBlob(S: AppState): Blob {
  return new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
}

export function backupFileName(S: AppState): string {
  const safeSoc = (S.set.society || 'E_Block').replace(/\W+/g, '_');
  return `${safeSoc}_Backup_${todayStr()}.json`;
}

export async function shareOrDownloadBackup(
  S: AppState,
  share: boolean,
  onToast: (msg: string) => void
): Promise<void> {
  const blob = buildBackupBlob(S);
  const fn = backupFileName(S);
  if (share) {
    const file = new File([blob], fn, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `${S.set.society} Backup` });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return;
      }
    }
  }
  downloadBlob(blob, fn);
  onToast('Backup downloaded');
}
