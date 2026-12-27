import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';

function parseInlineRuns(text: string): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts
    .filter(Boolean)
    .map((part) => {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        return new TextRun({ text: part.slice(2, -2), bold: true });
      }
      return new TextRun({ text: part.replace(/`([^`]+)`/g, '$1') });
    });
}

export async function buildDocxBuffer(title: string, subtitle: string, markdown: string): Promise<Buffer> {
  const clean = markdown
    .replace(/<followups>[\s\S]*?<\/followups>/gi, '')
    .replace(/\r\n/g, '\n');

  const paragraphs: Paragraph[] = [
    new Paragraph({
      text: title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
  ];

  if (subtitle) {
    paragraphs.push(
      new Paragraph({
        children: [new TextRun({ text: subtitle, italics: true, color: '4F46E5', size: 20 })],
        spacing: { after: 240 },
      })
    );
  }

  let inCodeBlock = false;
  for (const rawLine of clean.split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) {
      paragraphs.push(
        new Paragraph({
          children: [new TextRun({ text: line, font: 'Consolas', size: 18, color: '1F2937' })],
          spacing: { after: 40 },
          indent: { left: 360 },
        })
      );
      continue;
    }

    const trimmed = line.trim();
    if (!trimmed || trimmed === '---') {
      paragraphs.push(new Paragraph({ text: '', spacing: { after: 100 } }));
      continue;
    }

    if (trimmed.startsWith('### ')) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(4).replace(/\*\*/g, ''),
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 160, after: 80 },
        })
      );
    } else if (trimmed.startsWith('## ')) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(3).replace(/\*\*/g, ''),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 100 },
        })
      );
    } else if (trimmed.startsWith('# ')) {
      paragraphs.push(
        new Paragraph({
          text: trimmed.slice(2).replace(/\*\*/g, ''),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        })
      );
    } else if (/^[-*]\s+/.test(trimmed)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(trimmed.replace(/^[-*]\s+/, '')),
          bullet: { level: 0 },
          spacing: { after: 60 },
        })
      );
    } else if (/^\d+\.\s+/.test(trimmed)) {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(trimmed),
          spacing: { after: 60 },
          indent: { left: 260 },
        })
      );
    } else if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      // Keep table rows legible in plain paragraphs
      if (/^\|[\s-:|]+\|$/.test(trimmed)) continue;
      const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim()).join('   |   ');
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(cells),
          spacing: { after: 50 },
        })
      );
    } else {
      paragraphs.push(
        new Paragraph({
          children: parseInlineRuns(trimmed.replace(/\$\$/g, '')),
          spacing: { after: 100 },
        })
      );
    }
  }

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
