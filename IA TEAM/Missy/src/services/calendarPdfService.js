'use strict';

const PDFDocument = require('pdfkit');
const path        = require('path');
const os          = require('os');
const fs          = require('fs');

const RED    = '#a80101';
const WHITE  = '#ffffff';
const BLACK  = '#000000';
const DARK   = '#171820';
const GRAY   = '#555555';
const LGRAY  = '#eeeeee';
const MGRAY  = '#cccccc';

const TYPE_COLOR = { post: '#1090E0', carousel: RED,      reel: '#008844' };
const TYPE_LABEL = { post: 'Post',    carousel: 'Carrusel', reel: 'Reel / Video' };
const TYPE_RESP  = { post: 'Cristian', carousel: 'Cristian', reel: 'Steven' };
const TYPE_NETS  = {
  post:     'Instagram, Facebook y LinkedIn',
  carousel: 'Instagram y Facebook',
  reel:     'TikTok, Instagram Reels, Facebook',
};

function dayLabel(date) {
  try {
    return new Date(date + 'T12:00:00Z').toLocaleDateString('es-DO', {
      weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
    });
  } catch { return date; }
}

/**
 * Generates a professional PDF calendar and returns the file path.
 */
async function generateCalendarPdf(calendar, trends, noraReport) {
  const pieces    = calendar.pieces || [];
  const weekStart = calendar.week || pieces[0]?.date || '';
  const weekEnd   = pieces[pieces.length - 1]?.date || weekStart;
  const outPath   = path.join(os.tmpdir(), `carbot-calendario-${Date.now()}.pdf`);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40, bufferPages: true });
    const stream = fs.createWriteStream(outPath);
    doc.pipe(stream);

    const W = doc.page.width - 80; // usable width

    // ── COVER ──────────────────────────────────────────────────────────────
    // Header bar
    doc.rect(0, 0, doc.page.width, 90).fill(DARK);
    doc.fontSize(22).fillColor(WHITE).font('Helvetica-Bold')
      .text('CARBOT', 40, 22, { continued: true })
      .fillColor(RED).text(' · CALENDARIO SEMANAL', { continued: false });
    doc.fontSize(11).fillColor(MGRAY).font('Helvetica')
      .text(`Semana del ${weekStart} al ${weekEnd}`, 40, 56);

    // Summary boxes
    const postCount     = pieces.filter(p => p.type === 'post').length;
    const carouselCount = pieces.filter(p => p.type === 'carousel').length;
    const reelCount     = pieces.filter(p => p.type === 'reel').length;

    const boxY  = 105;
    const boxH  = 52;
    const boxW  = (W - 20) / 3;
    const boxes = [
      { label: 'Posts',      value: postCount,     color: TYPE_COLOR.post },
      { label: 'Carruseles', value: carouselCount, color: TYPE_COLOR.carousel },
      { label: 'Reels',      value: reelCount,     color: TYPE_COLOR.reel },
    ];
    boxes.forEach((b, i) => {
      const x = 40 + i * (boxW + 10);
      doc.rect(x, boxY, boxW, boxH).fill(b.color);
      doc.fontSize(26).fillColor(WHITE).font('Helvetica-Bold')
        .text(String(b.value), x, boxY + 6, { width: boxW, align: 'center' });
      doc.fontSize(10).fillColor(WHITE).font('Helvetica')
        .text(b.label, x, boxY + 32, { width: boxW, align: 'center' });
    });

    // Theme line
    const themeY = boxY + boxH + 14;
    doc.fontSize(11).fillColor(GRAY).font('Helvetica-Oblique')
      .text(`Tema central: ${trends?.weekTheme || 'CarBot en tendencia'}`, 40, themeY);

    // Divider
    const tableTop = themeY + 24;
    doc.moveTo(40, tableTop).lineTo(40 + W, tableTop).strokeColor(MGRAY).lineWidth(1).stroke();

    // ── QUICK TABLE ────────────────────────────────────────────────────────
    const colY = tableTop + 8;
    doc.fontSize(9).fillColor(GRAY).font('Helvetica-Bold');
    const cols = [
      { label: '#',         x: 40,  w: 20 },
      { label: 'DÍA',       x: 64,  w: 90 },
      { label: 'HORA',      x: 158, w: 58 },
      { label: 'TIPO',      x: 220, w: 60 },
      { label: 'TEMA',      x: 284, w: 160 },
      { label: 'RESPONSABLE', x: 448, w: 70 },
      { label: 'REDES',     x: 522, w: 73 },
    ];
    cols.forEach(c => doc.text(c.label, c.x, colY, { width: c.w }));

    let rowY = colY + 14;
    doc.moveTo(40, rowY).lineTo(40 + W, rowY).strokeColor(MGRAY).lineWidth(0.5).stroke();
    rowY += 4;

    pieces.forEach((p, i) => {
      const color = TYPE_COLOR[p.type] || BLACK;
      const bg    = i % 2 === 0 ? WHITE : '#f9f9f9';
      doc.rect(40, rowY - 2, W, 16).fill(bg);

      doc.fontSize(8).font('Helvetica').fillColor(BLACK);
      doc.text(String(i + 1), cols[0].x, rowY, { width: cols[0].w });
      doc.text(dayLabel(p.date), cols[1].x, rowY, { width: cols[1].w });
      doc.text(p.publishTime || '11:00 AM', cols[2].x, rowY, { width: cols[2].w });

      doc.fontSize(8).font('Helvetica-Bold').fillColor(color)
        .text(TYPE_LABEL[p.type] || p.type, cols[3].x, rowY, { width: cols[3].w });

      doc.fontSize(8).font('Helvetica').fillColor(BLACK)
        .text((p.title || p.hook || '').slice(0, 40), cols[4].x, rowY, { width: cols[4].w });
      doc.text(TYPE_RESP[p.type] || 'Cristian', cols[5].x, rowY, { width: cols[5].w });
      doc.text((TYPE_NETS[p.type] || '').slice(0, 30), cols[6].x, rowY, { width: cols[6].w });

      rowY += 18;
      if (rowY > doc.page.height - 60) {
        doc.addPage();
        rowY = 40;
      }
    });

    // ── PIECE DETAIL PAGES ─────────────────────────────────────────────────
    pieces.forEach((p, i) => {
      doc.addPage();
      const color = TYPE_COLOR[p.type] || BLACK;

      // Piece header bar
      doc.rect(0, 0, doc.page.width, 52).fill(color);
      doc.fontSize(13).fillColor(WHITE).font('Helvetica-Bold')
        .text(`${i + 1}. ${dayLabel(p.date)} · ${TYPE_LABEL[p.type] || p.type} · ${p.publishTime || ''}`, 40, 10, { width: W });
      doc.fontSize(10).fillColor(WHITE).font('Helvetica')
        .text(p.title || p.hook || '', 40, 30, { width: W });

      let y = 66;

      function section(title, content) {
        if (!content) return;
        const contentStr = String(content).trim();
        if (!contentStr) return;
        // Estimate height needed; if it won't fit cleanly start a new page
        const textH = doc.heightOfString(contentStr, { width: W });
        const needed = 13 + textH + 10;
        if (y + needed > doc.page.height - 40) { doc.addPage(); y = 40; }
        doc.fontSize(9).fillColor(color).font('Helvetica-Bold').text(title.toUpperCase(), 40, y);
        y += 13;
        doc.fontSize(9).fillColor(BLACK).font('Helvetica').text(contentStr, 40, y, { width: W });
        y += textH + 10;
      }

      section('Hook', p.hook);
      section('Cuerpo', p.body);
      section('CTA', p.cta);
      section('Idea de diseño', p.designIdea);

      if (p.type === 'carousel' && p.slides?.length) {
        p.slides.forEach((s, si) => {
          section(`Slide ${si + 1}${s.title ? ': ' + s.title : ''}`, s.body || s.visual || '');
        });
      }

      if (p.type === 'reel') {
        section('Guión (voz en off)', p.voiceScript);
        section('Problema', p.problem);
        section('Solución', p.solution);
        section('Beneficio', p.benefit);
        if (p.scenes?.length) {
          p.scenes.forEach((sc, si) => {
            const sceneContent = [
              sc.visual && `Visual: ${sc.visual}`,
              sc.textOnScreen && `Texto: ${sc.textOnScreen}`,
              sc.voiceLine && `Voz: ${sc.voiceLine}`,
            ].filter(Boolean).join('\n');
            section(`Escena ${si + 1} (${sc.seconds || ''})`, sceneContent);
          });
        }
      }

      section('Caption para redes', p.caption);
      section('Prompt DALL-E', p.dallePrompt);
    });

    // Page numbers
    const totalPages = doc.bufferedPageRange().count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(i);
      doc.fontSize(8).fillColor(MGRAY).font('Helvetica')
        .text(`CarBot · Calendario Semanal · Página ${i + 1} de ${totalPages}`,
          40, doc.page.height - 25, { width: W, align: 'center' });
    }

    doc.end();
    stream.on('finish', () => resolve(outPath));
    stream.on('error', reject);
  });
}

module.exports = { generateCalendarPdf };
