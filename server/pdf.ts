import PDFDocument from 'pdfkit';

export function buildPdfBuffer(title: string, subtitle: string, bodyLines: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'LETTER' });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(20).fillColor('#1e1b4b').text(title, { align: 'left' });
    if (subtitle) {
      doc.moveDown(0.3).fontSize(10).fillColor('#4f46e5').text(subtitle);
    }
    doc.moveDown(0.8);
    doc.strokeColor('#e2e8f0').lineWidth(1).moveTo(50, doc.y).lineTo(562, doc.y).stroke();
    doc.moveDown(0.8);

    doc.fontSize(11).fillColor('#1f2937');
    for (const raw of bodyLines) {
      const line = raw.trim();
      if (!line) {
        doc.moveDown(0.45);
        continue;
      }
      if (line.startsWith('### ')) {
        doc.moveDown(0.3).fontSize(12).fillColor('#312e81').text(line.slice(4));
        doc.fontSize(11).fillColor('#1f2937');
      } else if (line.startsWith('## ')) {
        doc.moveDown(0.4).fontSize(14).fillColor('#1e1b4b').text(line.slice(3));
        doc.fontSize(11).fillColor('#1f2937');
      } else if (line.startsWith('# ')) {
        doc.moveDown(0.5).fontSize(16).fillColor('#1e1b4b').text(line.slice(2));
        doc.fontSize(11).fillColor('#1f2937');
      } else {
        doc.text(line.replace(/\*\*/g, ''), { lineGap: 3 });
      }
    }

    doc.end();
  });
}

export function sendPdf(res: { setHeader: (k: string, v: string) => void; send: (b: Buffer) => void }, filename: string, buffer: Buffer) {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_') || 'document.pdf';
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.send(buffer);
}
