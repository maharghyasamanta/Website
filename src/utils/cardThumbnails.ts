import type { FlavorId } from '../data/flavors';

/**
 * Generates crisp procedural 2D preview thumbnails for the right-side carousel cards
 * so cards have zero external URL dependencies.
 */
export function createCardCanThumbnailDataUrl(flavor: FlavorId): string {
  const isBiryani =
    flavor === 'biriyani' ||
    flavor === 'bengali' ||
    flavor === 'momos' ||
    flavor === 'momo' ||
    flavor === 'darjeelingFried' ||
    flavor === 'darjeelingSteamed';
  const canvas = document.createElement('canvas');
  canvas.width = isBiryani ? 280 : 220;
  canvas.height = isBiryani ? 200 : 260;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const cx = canvas.width * 0.5;

  if (flavor === 'campa') {
    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, 240, 34, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Indigo-violet ribbed screw cap (fully visible with clean top margin)
    ctx.fillStyle = '#5436a6';
    ctx.beginPath();
    ctx.roundRect(cx - 14, 16, 28, 19, [4, 4, 2, 2]);
    ctx.fill();
    ctx.fillStyle = '#8b6ee0';
    for (let x = cx - 11; x <= cx + 9; x += 4) {
      ctx.fillRect(x, 18, 1.6, 15);
    }

    // Crystal-clear conical collar above high cola fill
    const collarGrad = ctx.createLinearGradient(cx - 22, 35, cx + 22, 52);
    collarGrad.addColorStop(0, 'rgba(226, 232, 240, 0.5)');
    collarGrad.addColorStop(0.5, 'rgba(248, 250, 252, 0.86)');
    collarGrad.addColorStop(1, 'rgba(148, 163, 184, 0.42)');
    ctx.fillStyle = collarGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 12, 35);
    ctx.lineTo(cx + 12, 35);
    ctx.lineTo(cx + 22, 52);
    ctx.lineTo(cx - 22, 52);
    ctx.closePath();
    ctx.fill();

    // High-fill dark reddish-mahogany cola torso & contoured PET waist
    const colaGrad = ctx.createLinearGradient(cx - 34, 0, cx + 34, 0);
    colaGrad.addColorStop(0, '#160502');
    colaGrad.addColorStop(0.35, '#46180d');
    colaGrad.addColorStop(0.68, '#2b0d06');
    colaGrad.addColorStop(1, '#120301');
    ctx.fillStyle = colaGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 22, 52);
    ctx.lineTo(cx + 22, 52);
    ctx.bezierCurveTo(cx + 33, 68, cx + 35, 84, cx + 35, 106);
    ctx.lineTo(cx + 35, 164);
    ctx.quadraticCurveTo(cx + 25, 185, cx + 33, 214);
    ctx.quadraticCurveTo(cx + 31, 238, cx + 14, 239);
    ctx.quadraticCurveTo(cx, 233, cx - 14, 239);
    ctx.quadraticCurveTo(cx - 31, 238, cx - 33, 214);
    ctx.quadraticCurveTo(cx - 25, 185, cx - 35, 164);
    ctx.lineTo(cx - 35, 106);
    ctx.bezierCurveTo(cx - 35, 84, cx - 33, 68, cx - 22, 52);
    ctx.closePath();
    ctx.fill();

    // Criss-cross PET shoulder glints
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (let y = 62; y <= 98; y += 11) {
      ctx.beginPath();
      ctx.moveTo(cx - 27, y);
      ctx.lineTo(cx + 27, y + 8);
      ctx.moveTo(cx + 27, y);
      ctx.lineTo(cx - 27, y + 8);
      ctx.stroke();
    }

    // Royal purple wrap label + Celebrating 50 Years + crimson-magenta splash + CAMPA COLA
    ctx.fillStyle = '#5a2d98';
    ctx.fillRect(cx - 35, 108, 70, 56);
    ctx.save();
    ctx.translate(cx + 1, 136);
    ctx.rotate(-0.18);
    const thGrad = ctx.createLinearGradient(-28, 14, 28, -14);
    thGrad.addColorStop(0, '#e33b35');
    thGrad.addColorStop(1, '#9b318a');
    ctx.fillStyle = thGrad;
    ctx.fillRect(-28, -18, 56, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14.5px Manrope, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAMPA', 0, 1);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 4.8px Manrope, sans-serif';
    ctx.fillText('CELEBRATING 50 YEARS', cx - 1, 117);
    ctx.font = '800 7.5px Manrope, sans-serif';
    ctx.fillText('COLA', cx + 2, 158);

    // Glossy PET vertical specular highlight
    const gloss = ctx.createLinearGradient(cx - 25, 0, cx - 11, 0);
    gloss.addColorStop(0, 'rgba(255,255,255,0)');
    gloss.addColorStop(0.5, 'rgba(255,255,255,0.24)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    ctx.fillRect(cx - 25, 54, 14, 178);

    return canvas.toDataURL('image/png');
  }

  if (
    flavor === 'campaLemon' ||
    flavor === 'campaColaCan' ||
    flavor === 'campaOrange'
  ) {
    // Sleek 250ml metallic Campa Heritage Cans matching the reference trio
    const bodyW = 74;
    const bodyX = cx - bodyW / 2;
    const bodyTop = 26;
    const bodyBottom = 232;

    const p =
      flavor === 'campaLemon'
        ? {
            body: ['#c9d312', '#f1f548', '#d7df1a', '#b6c10e'],
            slash: ['#0d7432', '#179948'],
            topText: '#143018',
            label1: 'LEMON',
            label2: 'FLAVOURED',
            labelColor: '#132815',
          }
        : flavor === 'campaOrange'
        ? {
            body: ['#b85409', '#f59f24', '#da7612', '#a84706'],
            slash: ['#9c1d18', '#751818'],
            topText: '#fff8ec',
            label1: 'ORANGE',
            label2: 'FLAVOURED',
            labelColor: '#fff7e8',
          }
        : {
            body: ['#2b1058', '#5626a0', '#3f197b', '#220b45'],
            slash: ['#df2b24', '#862583'],
            topText: '#ffffff',
            label1: 'COLA',
            label2: '',
            labelColor: '#ffffff',
          };

    // Ground shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 242, 37, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brushed silver sleek lid & neck
    const lidGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    lidGrad.addColorStop(0, '#94a3b8');
    lidGrad.addColorStop(0.35, '#f8fafc');
    lidGrad.addColorStop(0.7, '#cbd5e1');
    lidGrad.addColorStop(1, '#64748b');

    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.moveTo(bodyX + 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW - 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW, bodyTop + 7);
    ctx.lineTo(bodyX, bodyTop + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, bodyTop - 11, bodyW / 2 - 6, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Clipped metallic sleek can body
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [7, 7, 10, 10]);
    ctx.clip();

    const bodyGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    bodyGrad.addColorStop(0, p.body[0]);
    bodyGrad.addColorStop(0.35, p.body[1]);
    bodyGrad.addColorStop(0.68, p.body[2]);
    bodyGrad.addColorStop(1, p.body[3]);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop);

    // Diagonal brushstroke slash matching Poster 1
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.56);
    const sGrad = ctx.createLinearGradient(-34, 16, 34, -16);
    sGrad.addColorStop(0, p.slash[0]);
    sGrad.addColorStop(1, p.slash[1]);
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.moveTo(-36, -16);
    ctx.lineTo(-16, -21);
    ctx.lineTo(14, -18);
    ctx.lineTo(36, -21);
    ctx.lineTo(34, 16);
    ctx.lineTo(14, 21);
    ctx.lineTo(-14, 18);
    ctx.lineTo(-36, 21);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Celebrating 50 years header centered cleanly above slash
    ctx.fillStyle = p.topText;
    ctx.textAlign = 'center';
    ctx.font = '700 5.4px Manrope, sans-serif';
    ctx.fillText('CELEBRATING', cx, bodyTop + 42);
    ctx.font = '900 6.4px Manrope, sans-serif';
    ctx.fillText('50 YEARS', cx, bodyTop + 50);

    // Diagonal white CAMPA wordmark
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.56);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 18.5px Archivo, Manrope, sans-serif';
    ctx.fillText('CAMPA', 0, 0);
    ctx.restore();

    // Flavour title centered below slash
    ctx.fillStyle = p.labelColor;
    ctx.textAlign = 'center';
    if (p.label2) {
      ctx.font = '900 7.6px Archivo, Manrope, sans-serif';
      ctx.fillText(p.label1, cx + 2, 198);
      ctx.font = '700 5.2px Manrope, sans-serif';
      ctx.fillText(p.label2, cx + 2, 205);
    } else {
      ctx.font = '900 9.4px Archivo, Manrope, sans-serif';
      ctx.fillText(p.label1, cx + 2, 200);
    }

    // Green veg mark
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(bodyX + 7, bodyBottom - 19, 9, 9);
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bodyX + 7.5, bodyBottom - 18.5, 8, 8);
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(bodyX + 11.5, bodyBottom - 14.5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Metallic cylinder vertical highlight sheen
    const sheen = ctx.createLinearGradient(bodyX + 8, 0, bodyX + 26, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(bodyX + 8, bodyTop, 18, bodyBottom - bodyTop);

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'coffee') {
    // Sleek slim 300ml Paper Boat Zero Sparkling Coffee (Dark Roast) matte can
    const bodyW = 74;
    const bodyX = cx - bodyW / 2;
    const bodyTop = 26;
    const bodyBottom = 232;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 242, 37, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Brushed silver 202 sleek lid & shoulder neck
    const lidGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    lidGrad.addColorStop(0, '#94a3b8');
    lidGrad.addColorStop(0.35, '#f8fafc');
    lidGrad.addColorStop(0.7, '#cbd5e1');
    lidGrad.addColorStop(1, '#64748b');

    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.moveTo(bodyX + 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW - 6, bodyTop - 11);
    ctx.lineTo(bodyX + bodyW, bodyTop + 7);
    ctx.lineTo(bodyX, bodyTop + 7);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.ellipse(cx, bodyTop - 11, bodyW / 2 - 6, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Matte dark espresso body wrap
    const coffeeGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
    coffeeGrad.addColorStop(0, '#140a05');
    coffeeGrad.addColorStop(0.34, '#472a1a');
    coffeeGrad.addColorStop(0.62, '#2d190f');
    coffeeGrad.addColorStop(1, '#120804');
    ctx.fillStyle = coffeeGrad;
    ctx.beginPath();
    ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [7, 7, 10, 10]);
    ctx.fill();

    // Top roasted coffee bean garland silhouettes
    const beans: Array<[number, number, number, number, number]> = [
      [cx - 22, bodyTop + 18, 9, 6, 0.4],
      [cx - 5, bodyTop + 14, 10, 6.5, -0.3],
      [cx + 12, bodyTop + 18, 9.5, 6, 0.5],
      [cx + 26, bodyTop + 15, 8, 5.5, -0.4],
    ];
    for (const [bx, by, rx, ry, rot] of beans) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.fillStyle = '#6e3a1b';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1b0b04';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.7, 0);
      ctx.quadraticCurveTo(0, 2, rx * 0.7, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Small green leaf accent
    ctx.fillStyle = '#4d8f2d';
    ctx.beginPath();
    ctx.ellipse(cx + 22, bodyTop + 26, 7, 3, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // White crown + paper boat
    ctx.fillStyle = '#fff9ee';
    ctx.beginPath();
    ctx.moveTo(cx - 10, 92);
    ctx.lineTo(cx - 6, 84);
    ctx.lineTo(cx, 89);
    ctx.lineTo(cx, 81);
    ctx.lineTo(cx + 6, 89);
    ctx.lineTo(cx + 10, 84);
    ctx.lineTo(cx + 10, 92);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10.5px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('paper boat', cx, 108);

    // Golden script "zero"
    ctx.save();
    ctx.translate(cx, 134);
    ctx.rotate(-0.05);
    ctx.fillStyle = '#f5c624';
    ctx.font = '900 italic 28px Georgia, serif';
    ctx.fillText('zero', 0, 6);
    ctx.restore();

    ctx.fillStyle = '#f6dfad';
    ctx.font = '800 6.8px Manrope, sans-serif';
    ctx.fillText('SPARKLING COFFEE', cx, 166);
    ctx.fillStyle = '#e5aa3b';
    ctx.font = '700 6.4px Manrope, sans-serif';
    ctx.fillText('DARK ROAST', cx, 177);
    ctx.fillStyle = 'rgba(255,244,218,0.84)';
    ctx.font = '600 5.6px Inter, sans-serif';
    ctx.fillText('NO SUGAR | 300ml', cx, 206);

    // Bottom silver aluminum chime
    ctx.fillStyle = lidGrad;
    ctx.beginPath();
    ctx.roundRect(bodyX + 6, bodyBottom - 3, bodyW - 12, 9, [0, 0, 7, 7]);
    ctx.fill();

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'biriyani') {
    // Contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, 180, 74, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Soft rising aromatic steam wisps
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.45)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 24;
      ctx.beginPath();
      ctx.moveTo(sx, 54);
      ctx.quadraticCurveTo(sx - 9, 38, sx + 4, 24);
      ctx.quadraticCurveTo(sx + 10, 15, sx - 2, 8);
      ctx.stroke();
    }
    ctx.restore();

    // Brass side handles
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.arc(cx - 72, 112, 13, Math.PI * 0.55, Math.PI * 1.45);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 72, 112, 13, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();

    // Fluffy saffron basmati rice dome
    const riceGrad = ctx.createRadialGradient(cx - 18, 66, 8, cx, 84, 68);
    riceGrad.addColorStop(0, '#fffbeb');
    riceGrad.addColorStop(0.55, '#fbbf24');
    riceGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(cx, 94, 64, 46, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    const flecks = [
      [-32, 74, '#fef3c7'],
      [-12, 62, '#dc2626'],
      [18, 70, '#fffbeb'],
      [36, 82, '#7c2d12'],
      [-4, 82, '#f59e0b'],
      [22, 60, '#fef3c7'],
      [-24, 86, '#b91c1c'],
      [8, 86, '#fffbeb'],
    ] as const;
    for (const [dx, py, col] of flecks) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(cx + dx, py, 4.5, 2, dx * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mint garnish
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.ellipse(cx + 26, 54, 10, 5, 0.35, 0, Math.PI * 2);
    ctx.ellipse(cx + 37, 59, 9.5, 4.8, 0.8, 0, Math.PI * 2);
    ctx.fill();

    // Roasted Chicken Drumstick (Leg Piece) crowning the handi
    ctx.save();
    ctx.translate(cx - 4, 52);
    ctx.rotate(-0.2);

    ctx.fillStyle = '#f5efe0';
    ctx.beginPath();
    ctx.roundRect(12, -4, 24, 8, 3.5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(36, -3, 4.5, 0, Math.PI * 2);
    ctx.arc(36, 3, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const legGrad = ctx.createRadialGradient(-9, -6, 2, -5, 0, 28);
    legGrad.addColorStop(0, '#f59e0b');
    legGrad.addColorStop(0.45, '#c2410c');
    legGrad.addColorStop(0.85, '#7c2d12');
    legGrad.addColorStop(1, '#451405');
    ctx.fillStyle = legGrad;
    ctx.beginPath();
    ctx.ellipse(-5, 0, 23, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(69, 10, 10, 0.72)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-15, -6);
    ctx.lineTo(-8, 5);
    ctx.moveTo(-4, -7);
    ctx.lineTo(2, 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 245, 220, 0.44)';
    ctx.beginPath();
    ctx.ellipse(-10, -5, 8, 2.8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Hammered copper handi body
    const potGrad = ctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    potGrad.addColorStop(0, '#451a03');
    potGrad.addColorStop(0.3, '#d97706');
    potGrad.addColorStop(0.5, '#fbbf24');
    potGrad.addColorStop(0.75, '#b45309');
    potGrad.addColorStop(1, '#451a03');

    ctx.fillStyle = potGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 70, 94);
    ctx.bezierCurveTo(cx - 78, 145, cx - 54, 178, cx, 179);
    ctx.bezierCurveTo(cx + 54, 178, cx + 78, 145, cx + 70, 94);
    ctx.closePath();
    ctx.fill();

    // Flared brass rim
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.ellipse(cx, 94, 72, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold italic 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Chicken Biriyani', cx, 140);
    ctx.fillStyle = '#fbcfe8';
    ctx.fillRect(cx - 24, 146, 48, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 8px Manrope, sans-serif';
    ctx.fillText('COPPER HANDI DUM', cx, 160);

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'momos') {
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx + 2, 160, 88, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b98952';
    ctx.beginPath();
    ctx.roundRect(cx - 72, 92, 144, 62, 12);
    ctx.fill();
    ctx.fillStyle = '#4e8a26';
    ctx.beginPath();
    ctx.ellipse(cx, 94, 64, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      ctx.fillStyle = '#dfd0b4';
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * 28, 92 + Math.sin(a) * 10, 18, 10, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'momo') {
    const cy = 102;
    ctx.save();
    // Soft plate drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 54, 96, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rough-edged dark slate plate
    ctx.fillStyle = '#23262b';
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const chip = 1 + Math.sin(a * 7 + 0.4) * 0.024 + Math.cos(a * 13) * 0.015;
      const px = cx + Math.cos(a) * 86 * chip;
      const py = cy + Math.sin(a) * 58 * chip;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,206,214,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Terracotta bowl with teal interior & chilli crisp
    ctx.fillStyle = '#a46f56';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 8, 22, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b6f78';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 7, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8c1c0e';
    ctx.beginPath();
    ctx.ellipse(cx - 46, cy + 8, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 6 golden-brown glazed crescent momos
    const spots = [
      [8, -28, 0.25],
      [42, -12, -0.7],
      [4, -2, 1.0],
      [46, 16, 1.9],
      [12, 28, -1.2],
      [-16, -22, 2.2],
    ];
    for (const [dx, dy, rot] of spots) {
      ctx.save();
      ctx.translate(cx + dx, cy + dy);
      ctx.rotate(rot);
      const mg = ctx.createRadialGradient(-3, -4, 2, 0, 0, 22);
      mg.addColorStop(0, '#e3ae62');
      mg.addColorStop(0.55, '#c2381a');
      mg.addColorStop(1, '#58150a');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,158,0.42)';
      ctx.lineWidth = 1;
      for (let p = -10; p <= 10; p += 5) {
        ctx.beginPath();
        ctx.moveTo(p, -9);
        ctx.lineTo(p * 0.85, -1);
        ctx.stroke();
      }
      // Spring onion & coriander garnish
      ctx.fillStyle = '#86b83c';
      ctx.fillRect(-6, -3, 4, 4);
      ctx.fillStyle = '#3f8a35';
      ctx.beginPath();
      ctx.arc(5, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'darjeelingFried' || flavor === 'darjeelingSteamed') {
    const cy = 104;
    const isFried = flavor === 'darjeelingFried';
    ctx.save();
    ctx.translate(cx + 8, cy);
    ctx.rotate(-0.18);

    // Soft walnut board drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.roundRect(-92, -38, 174, 88, 14);
    ctx.fill();

    // Paddle handle (left) + hang hole
    const wg = ctx.createLinearGradient(-136, -42, 86, 46);
    wg.addColorStop(0, '#72462d');
    wg.addColorStop(0.5, '#996542');
    wg.addColorStop(1, '#7a4d32');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(-130, -10, 56, 20, 9);
    ctx.roundRect(-84, -40, 168, 80, 12);
    ctx.fill();
    ctx.fillStyle = '#141110';
    ctx.beginPath();
    ctx.arc(-118, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle routed rim
    ctx.strokeStyle = 'rgba(235,190,145,0.22)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-78, -34, 156, 68, 9);
    ctx.stroke();

    // Ruffled green lettuce tucked behind left shoulder
    ctx.fillStyle = '#7eb842';
    ctx.beginPath();
    ctx.ellipse(-44, -14, 24, 15, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a8d46e';
    ctx.beginPath();
    ctx.ellipse(-36, -18, 16, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Turned dark hardwood sauce bowl + chunky tomato-chilli dip
    ctx.fillStyle = '#472a18';
    ctx.beginPath();
    ctx.arc(-52, 8, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cf3518';
    ctx.beginPath();
    ctx.arc(-52, 8, 14, 0, Math.PI * 2);
    ctx.fill();

    // Spring onion stalks along top edge
    ctx.strokeStyle = '#6db53c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-42, -26);
    ctx.quadraticCurveTo(10, -33, 64, -23);
    ctx.stroke();

    // Five slim Darjeeling crescent momos
    const spots = isFried
      ? [
          [-16, 12, 0.32],
          [8, -6, -0.22],
          [24, 18, 0.55],
          [44, -2, -0.38],
          [60, 16, 0.18],
        ]
      : [
          [-12, 16, 0.28],
          [22, 20, 0.04],
          [56, 15, -0.28],
          [6, -6, 0.18],
          [42, -5, -0.18],
        ];
    for (const [dx, dy, rot] of spots) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(rot);
      const mg = ctx.createRadialGradient(-2, -3, 1.5, 0, 0, 18);
      if (isFried) {
        mg.addColorStop(0, '#eeb974');
        mg.addColorStop(0.6, '#d24014');
        mg.addColorStop(1, '#7a250a');
      } else {
        mg.addColorStop(0, '#faf3e4');
        mg.addColorStop(0.65, '#e8dcc3');
        mg.addColorStop(1, '#cbb99a');
      }
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isFried ? 'rgba(255,214,158,0.45)' : 'rgba(130,112,86,0.34)';
      ctx.lineWidth = 0.9;
      for (let p = -10; p <= 10; p += 4) {
        ctx.beginPath();
        ctx.moveTo(p, -6);
        ctx.lineTo(p * 0.85, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  if (flavor === 'bengali') {
    // Ground platter shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.beginPath();
    ctx.ellipse(cx + 4, 158, 102, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Generous scalloped white porcelain dinner plate centered cleanly (no baked-in pill)
    ctx.save();
    ctx.translate(cx, 106);
    const scallops = 24;
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const flute = 1 + 0.036 * Math.cos(a * scallops);
      const px = Math.cos(a) * 108 * flute;
      const py = Math.sin(a) * 66 * flute;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const plateGrad = ctx.createRadialGradient(-22, -18, 14, 0, 0, 114);
    plateGrad.addColorStop(0, '#ffffff');
    plateGrad.addColorStop(0.76, '#f8fafc');
    plateGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = plateGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner bright ivory & sunny saffron-yellow basmati bed
    const riceGrad = ctx.createRadialGradient(-12, -10, 12, 0, 2, 94);
    riceGrad.addColorStop(0, '#fefce8');
    riceGrad.addColorStop(0.55, '#fde047');
    riceGrad.addColorStop(1, '#eab308');
    ctx.fillStyle = riceGrad;
    ctx.beginPath();
    ctx.ellipse(0, -4, 88, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 54; i++) {
      const rx = Math.sin(i * 17.3) * 68;
      const ry = Math.cos(i * 11.7) * 38 - 4;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(i * 0.9);
      ctx.fillStyle = i % 2 === 0 ? '#fffbeb' : '#d97706';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.2, 2.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Kolkata braised golden-tan chicken leg piece (left)
    ctx.save();
    ctx.translate(-34, -4);
    ctx.rotate(0.5);
    ctx.fillStyle = '#f3ead3';
    ctx.beginPath();
    ctx.roundRect(12, -4.5, 26, 9, 3.5);
    ctx.fill();
    const chGrad = ctx.createRadialGradient(-10, -5, 2, -7, 0, 28);
    chGrad.addColorStop(0, '#dfba84');
    chGrad.addColorStop(0.55, '#b67d44');
    chGrad.addColorStop(1, '#78481d');
    ctx.fillStyle = chGrad;
    ctx.beginPath();
    ctx.ellipse(-7, 0, 26, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Whole boiled white egg (top-right)
    ctx.save();
    ctx.translate(22, -26);
    ctx.rotate(0.28);
    const eggGrad = ctx.createRadialGradient(-5, -6, 2, 0, 0, 22);
    eggGrad.addColorStop(0, '#ffffff');
    eggGrad.addColorStop(0.75, '#f5efe2');
    eggGrad.addColorStop(1, '#d6cbb8');
    ctx.fillStyle = eggGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Signature golden-yellow braised Bengali aloo (bottom-right)
    ctx.save();
    ctx.translate(28, 12);
    const alooGrad = ctx.createRadialGradient(-7, -7, 2, 0, 0, 30);
    alooGrad.addColorStop(0, '#facc15');
    alooGrad.addColorStop(0.65, '#ca8a04');
    alooGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = alooGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();

    return canvas.toDataURL('image/png');
  }

  if (flavor === 'spirit') {
    // Ground walnut bar shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(cx - 18, 236, 36, 7.5, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 30, 238, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Behind-left craft spirit bottle
    const bx = cx - 28;
    // Matte black ribbed screw cap + collar
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.roundRect(bx - 10, 24, 20, 22, [3, 3, 1, 1]);
    ctx.fill();
    ctx.fillStyle = '#27272a';
    ctx.fillRect(bx - 11, 47, 22, 4);

    // Bottle glass body + sloped shoulder
    const bottleGlass = ctx.createLinearGradient(bx - 26, 0, bx + 26, 0);
    bottleGlass.addColorStop(0, '#361a08');
    bottleGlass.addColorStop(0.32, '#8b4714');
    bottleGlass.addColorStop(0.68, '#5e2b09');
    bottleGlass.addColorStop(1, '#261104');
    ctx.fillStyle = bottleGlass;
    ctx.beginPath();
    ctx.moveTo(bx - 9, 51);
    ctx.lineTo(bx + 9, 51);
    ctx.lineTo(bx + 10, 74);
    ctx.quadraticCurveTo(bx + 26, 86, bx + 27, 108);
    ctx.lineTo(bx + 27, 224);
    ctx.quadraticCurveTo(bx + 27, 234, bx + 18, 234);
    ctx.lineTo(bx - 18, 234);
    ctx.quadraticCurveTo(bx - 27, 234, bx - 27, 224);
    ctx.lineTo(bx - 27, 108);
    ctx.quadraticCurveTo(bx - 26, 86, bx - 10, 74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 228, 196, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Cream cotton bottle label with gold rule border
    ctx.fillStyle = '#f3ebd8';
    ctx.beginPath();
    ctx.roundRect(bx - 22, 118, 44, 58, 2);
    ctx.fill();
    ctx.strokeStyle = '#c59b43';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(bx - 19, 121, 38, 52);
    ctx.fillStyle = '#1c150f';
    ctx.font = '700 10px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPIRIT', bx, 145);
    ctx.fillStyle = '#735e47';
    ctx.font = '600 5.5px Georgia, serif';
    ctx.fillText('60 ML', bx, 159);

    // Foreground-right heavy-base rocks tumbler
    const gx = cx + 28;
    const gTop = 148;
    const gBot = 236;
    const gTopHalf = 30;
    const gBotHalf = 25;

    // Amber spirit liquid inside tumbler
    const liqGrad = ctx.createLinearGradient(gx - 26, 174, gx + 26, 222);
    liqGrad.addColorStop(0, '#c2701c');
    liqGrad.addColorStop(0.55, '#964910');
    liqGrad.addColorStop(1, '#5d2907');
    ctx.fillStyle = liqGrad;
    ctx.beginPath();
    ctx.moveTo(gx - 27, 176);
    ctx.lineTo(gx + 27, 176);
    ctx.lineTo(gx + 23, 220);
    ctx.lineTo(gx - 23, 220);
    ctx.closePath();
    ctx.fill();

    // Two crystal ice cubes inside
    ctx.fillStyle = 'rgba(232, 245, 255, 0.56)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.save();
    ctx.translate(gx - 9, 186);
    ctx.rotate(-0.18);
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.save();
    ctx.translate(gx + 10, 182);
    ctx.rotate(0.22);
    ctx.fillRect(-9, -9, 18, 18);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();

    // Thick glass shell & heavy optical base
    ctx.strokeStyle = 'rgba(232, 245, 250, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx - gTopHalf, gTop);
    ctx.lineTo(gx - gBotHalf, gBot);
    ctx.lineTo(gx + gBotHalf, gBot);
    ctx.lineTo(gx + gTopHalf, gTop);
    ctx.stroke();

    // Heavy 15mm optical glass base block
    ctx.fillStyle = 'rgba(220, 238, 245, 0.36)';
    ctx.beginPath();
    ctx.roundRect(gx - 24, 220, 48, 15, 3);
    ctx.fill();

    // Elliptical glass rim highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(gx, gTop, gTopHalf, 6, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  // Diet Classic & Zero Lime 350ml brushed aluminum cans (fully visible top-to-bottom)
  const isBlue = flavor === 'blue';
  const bodyW = 92;
  const bodyX = cx - bodyW / 2;
  const bodyTop = 34;
  const bodyBottom = 228;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  ctx.ellipse(cx + 4, 240, 44, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const neckGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
  neckGrad.addColorStop(0, '#94a3b8');
  neckGrad.addColorStop(0.35, '#f8fafc');
  neckGrad.addColorStop(0.7, '#cbd5e1');
  neckGrad.addColorStop(1, '#64748b');

  // Tapered aluminum top shoulder
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(bodyX + 8, bodyTop - 13);
  ctx.lineTo(bodyX + bodyW - 8, bodyTop - 13);
  ctx.lineTo(bodyX + bodyW, bodyTop + 8);
  ctx.lineTo(bodyX, bodyTop + 8);
  ctx.closePath();
  ctx.fill();

  // Rolled aluminum top rim & subtle pull tab detail
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(cx, bodyTop - 13, bodyW / 2 - 8, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx + 2, bodyTop - 13, 10, 2.6, 0, 0, Math.PI * 2);
  ctx.stroke();

  const bodyGrad = ctx.createLinearGradient(bodyX, 0, bodyX + bodyW, 0);
  if (isBlue) {
    bodyGrad.addColorStop(0, '#0c2352');
    bodyGrad.addColorStop(0.32, '#3b82f6');
    bodyGrad.addColorStop(0.55, '#1d4ed8');
    bodyGrad.addColorStop(1, '#081a3d');
  } else {
    bodyGrad.addColorStop(0, '#042f22');
    bodyGrad.addColorStop(0.32, '#10b981');
    bodyGrad.addColorStop(0.55, '#057a55');
    bodyGrad.addColorStop(1, '#022319');
  }

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX, bodyTop, bodyW, bodyBottom - bodyTop, [8, 8, 12, 12]);
  ctx.fill();

  const sheen = ctx.createLinearGradient(bodyX + 12, 0, bodyX + 34, 0);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.28)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(bodyX + 12, bodyTop + 5, 22, bodyBottom - bodyTop - 10);

  // Twin-berry crest emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, 100, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isBlue ? '#1e40af' : '#065f46';
  ctx.beginPath();
  ctx.arc(cx, 100, 17.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isBlue ? '#60a5fa' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(cx - 5.5, 103, 6, 0, Math.PI * 2);
  ctx.arc(cx + 5.5, 104, 6.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold italic 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(isBlue ? 'Zero Lime' : 'Diet Soda', cx, 148);

  ctx.fillStyle = '#fbcfe8';
  ctx.fillRect(cx - 21, 155, 42, 2);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = 'bold 8.5px Manrope, sans-serif';
  ctx.fillText('ZERO SUGAR', cx, 172);
  ctx.font = '600 8px Inter, sans-serif';
  ctx.fillText('350ml', cx, 208);

  // Brushed aluminum base bevel
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.roundRect(bodyX + 7, bodyBottom - 3, bodyW - 14, 10, [0, 0, 8, 8]);
  ctx.fill();

  return canvas.toDataURL('image/png');
}
