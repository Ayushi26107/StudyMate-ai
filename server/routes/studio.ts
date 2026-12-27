import { Router, type Response } from 'express';
import { requireAuth, type AuthedRequest } from '../auth.ts';
import {
  extractJsonFromLLM,
  generateChatCompletionFull,
  handleLLMError,
  parseFollowUps,
  streamChatCompletion,
  type ThinkingLevel,
} from '../llm.ts';
import { buildPdfBuffer, sendPdf } from '../pdf.ts';
import { buildDocxBuffer } from '../docxExport.ts';
import { collectDocumentContext } from './core.ts';

const router = Router();

function sendError(res: Response, status: number, detail: string) {
  res.status(status).json({ detail });
}

type StudioMode = 'deep_notes' | 'feynman' | 'quiz_flashcards' | 'solver';

function normalizeMode(raw: unknown): StudioMode {
  const m = String(raw || '').toLowerCase();
  if (m === 'feynman' || m === 'quiz_flashcards' || m === 'solver') return m;
  return 'deep_notes';
}

function normalizeThinking(raw: unknown, mode: StudioMode): ThinkingLevel {
  const t = String(raw || '').toLowerCase();
  if (t === 'minimal' || t === 'low' || t === 'medium' || t === 'high') return t;
  if (mode === 'solver') return 'low';
  return 'minimal';
}

function buildStudioPrompt(
  mode: Exclude<StudioMode, 'quiz_flashcards'>,
  opts: {
    educationLevel: string;
    language: string;
    docNames: string[];
    contextText: string;
    hasMultimodal: boolean;
    prompt: string;
  }
): { system: string; user: string } {
  const sourceHeader = opts.docNames.length > 0
    ? `Selected study materials: ${opts.docNames.join(', ')}.
- Cross-Document Synthesis: Connect ideas across pages, chapters, and files to reveal the bigger picture.
- Multimodal Vision: Actively inspect and interpret charts, graphs, tables, equations, handwritten notes, and diagrams inside attached PDFs or images.
- Source Grounding: Cite page numbers/sections inline (e.g., [File Name, p. X]). Whenever you expand with outside expert knowledge not in the uploaded material, clearly start that section or paragraph with "**Beyond your notes:**".${opts.contextText ? `\n\nEXTRACTED TEXT EXCERPTS:\n${opts.contextText}` : ''}`
    : `No documents were attached. Provide a rigorous, exam-ready explanation and label broader expert extensions cleanly when helpful.`;

  const baseHeader = `You are Studymate-AI, a frontier-grade AI study partner for a ${opts.educationLevel} student. Language: ${opts.language}. Write completely original, freshly paraphrased content with your own examples (never quote textbook passages verbatim). Use clean Markdown, LaTeX math ($inline$ / $$display$$), and properly labeled fenced code blocks. End with exactly 3 proactive next steps written from the student's voice inside <followups>["Step 1?", "Step 2?", "Step 3?"]</followups>.`;

  if (mode === 'deep_notes') {
    return {
      system: `${baseHeader}

ACTIVE MODE: [DEEP NOTES MODE]
Synthesize the material into a master-level, exam-ready study guide:
1. Start with a crisp **Executive Overview** (2-3 sentences).
2. Use hierarchical headings (\`##\` / \`###\`) and **bold key terms**.
3. Include a **Real-World Analogy** for each major difficult concept.
4. Include at least one **Markdown Comparison Table** (e.g. comparing methods, formulas, cases, or pros/cons).
5. Add a **Visual & Diagram Breakdown** section when PDFs/images contain charts, diagrams, or handwritten annotations.
6. Finish with **High-Yield Exam Checklist** (3-5 bullet takeaways).

${sourceHeader}`,
      user: opts.prompt || `Create comprehensive Deep Notes synthesizing the selected study materials (${opts.docNames.join(', ') || 'this topic'}).`,
    };
  }

  if (mode === 'feynman') {
    return {
      system: `${baseHeader}

ACTIVE MODE: [FEYNMAN EXPLAIN MODE]
Teach with radical clarity so even a beginner achieves instant intuition, then elevate to exam mastery:
1. **The 30-Second Intuition**: Explain the core idea in plain, everyday language with zero jargon.
2. **Everyday Analogy**: Walk through one vivid, memorable analogy mapping each moving part.
3. **Common Misconceptions**: Call out 2-3 places students confuse themselves.
4. **Exam-Ready Technical Definition**: Deliver the exact formal definition, governing formulas (in LaTeX), and precise terminology.
5. **Quick Bridge Table**: Map Simple Idea | Formal Term | Why It Matters.

${sourceHeader}`,
      user: opts.prompt || `Explain the core concepts in the selected study materials (${opts.docNames.join(', ') || 'this topic'}) using the Feynman technique.`,
    };
  }

  // solver mode
  return {
    system: `${baseHeader}

ACTIVE MODE: [STEP-BY-STEP SOLVER MODE]
Solve math, algorithmic, coding, science, or logic problems with total rigor:
1. **Problem & Given Info**: Restate the problem clearly and list known variables/constraints (or extract the problem directly from any attached image/PDF!).
2. **Strategy**: State the theorem, formula, or algorithm chosen and why.
3. **Step-by-Step Derivation**: Number every step clearly, showing ALL intermediate algebra, substitutions, or dry-run traces in LaTeX/code without skipping steps.
4. **Common Exam Traps**: Highlight 2-3 mistakes students make on similar problems (sign errors, boundary cases, unit mismatches).
5. **Final Answer & Sanity Check**: Box/bold the final answer and verify it with units, dimensions, or a test case.

${sourceHeader}`,
    user: opts.prompt || `Identify and solve the key problems, derivations, or worked examples found in the selected study materials (${opts.docNames.join(', ') || 'this topic'}) step-by-step.`,
  };
}

// ==================== STREAMING TEXT MODES ====================

router.post('/studio/stream', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const mode = normalizeMode(req.body?.mode);
  if (mode === 'quiz_flashcards') {
    return sendError(res, 400, 'Use /api/studio/generate for quiz_flashcards structured output.');
  }

  const documentIds: number[] = Array.isArray(req.body?.document_ids)
    ? req.body.document_ids.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
    : [];
  const prompt = String(req.body?.prompt || '').trim();
  const model = typeof req.body?.model === 'string' && req.body.model.trim() ? req.body.model.trim() : undefined;
  const thinkingLevel = normalizeThinking(req.body?.thinking_level, mode);
  const language = String(req.body?.language || user.preferred_language || 'English');

  if (documentIds.length === 0 && !prompt) {
    return sendError(res, 400, 'Select at least one uploaded file or enter a topic/problem.');
  }

  const collected = collectDocumentContext(user.id, documentIds, prompt);
  const built = buildStudioPrompt(mode, {
    educationLevel: user.education_level || 'Undergraduate',
    language,
    docNames: collected.selectedDocs.map((d) => d.name),
    contextText: collected.contextText,
    hasMultimodal: collected.attachments.length > 0,
    prompt,
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  const emit = (payload: Record<string, unknown>) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  emit({
    type: 'meta',
    mode,
    sources_json: collected.sources,
    thinking_level: thinkingLevel,
  });

  try {
    const { text: rawText, model: usedModel } = await streamChatCompletion(
      [
        { role: 'system', content: built.system },
        { role: 'user', content: built.user },
      ],
      {
        model,
        thinkingLevel,
        attachments: collected.attachments,
        signal: abortController.signal,
        onDelta: (delta) => emit({ type: 'delta', text: delta }),
      }
    );

    if (abortController.signal.aborted && !rawText.trim()) {
      res.end();
      return;
    }

    const { content, followUps } = parseFollowUps(rawText);
    emit({
      type: 'done',
      mode,
      model: usedModel,
      content,
      follow_ups: followUps,
      sources_json: collected.sources,
    });
    res.end();
  } catch (err) {
    const e = handleLLMError(err);
    emit({ type: 'error', status: e.status, detail: e.detail });
    res.end();
  }
});

// ==================== STRUCTURED QUIZ & FLASHCARDS + NON-STREAMING FALLBACK ====================

router.post('/studio/generate', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const mode = normalizeMode(req.body?.mode);
  const documentIds: number[] = Array.isArray(req.body?.document_ids)
    ? req.body.document_ids.map((x: unknown) => Number(x)).filter((n: number) => Number.isFinite(n) && n > 0)
    : [];
  const prompt = String(req.body?.prompt || '').trim();
  const model = typeof req.body?.model === 'string' && req.body.model.trim() ? req.body.model.trim() : undefined;
  const thinkingLevel = normalizeThinking(req.body?.thinking_level, mode);
  const language = String(req.body?.language || user.preferred_language || 'English');
  const flashcardCount = Math.max(3, Math.min(12, Number(req.body?.flashcard_count || 6)));
  const mcqCount = Math.max(3, Math.min(10, Number(req.body?.mcq_count || 5)));

  if (documentIds.length === 0 && !prompt) {
    return sendError(res, 400, 'Select at least one uploaded file or enter a topic.');
  }

  const collected = collectDocumentContext(user.id, documentIds, prompt);
  const docNames = collected.selectedDocs.map((d) => d.name);

  try {
    if (mode === 'quiz_flashcards') {
      const system = `You are Studymate-AI, an expert assessment designer for a ${user.education_level || 'Undergraduate'} student. Language: ${language}.
Generate BOTH:
1. ${flashcardCount} active-recall flashcards (crisp, memorable Front question/prompt; concise, accurate Back answer).
2. ${mcqCount} challenging, exam-grade multiple-choice questions (4 realistic options WITHOUT "A)"/"B)" prefixes; set correct_answer to the EXACT text of the right option; include a sharp teaching explanation and difficulty "Easy" | "Medium" | "Hard").

Rules:
- Read charts, diagrams, handwritten notes, and equations inside any attached PDFs/images.
- Cite page/section in page_ref (e.g. "p. 2" or "Diagram 1" or "Beyond your notes").
- Write completely original questions and explanations.
${collected.contextText ? `\nEXTRACTED TEXT EXCERPTS:\n${collected.contextText}` : ''}`;

      const userPrompt = prompt || `Create an interactive Active Recall pack (flashcards + exam MCQs) from: ${docNames.join(', ') || 'the uploaded materials'}.`;

      const result = await generateChatCompletionFull(
        [
          { role: 'system', content: system },
          { role: 'user', content: userPrompt },
        ],
        {
          model,
          thinkingLevel,
          attachments: collected.attachments,
          responseFormat: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                flashcards: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      front: { type: 'string' },
                      back: { type: 'string' },
                      page_ref: { type: 'string' },
                    },
                    required: ['front', 'back'],
                  },
                },
                mcqs: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      question: { type: 'string' },
                      options: { type: 'array', items: { type: 'string' } },
                      correct_answer: { type: 'string' },
                      explanation: { type: 'string' },
                      page_ref: { type: 'string' },
                      difficulty: { type: 'string' },
                    },
                    required: ['question', 'options', 'correct_answer', 'explanation'],
                  },
                },
              },
              required: ['title', 'flashcards', 'mcqs'],
            },
          },
        }
      );

      const parsed = extractJsonFromLLM<{
        title?: string;
        flashcards?: Array<{ front?: string; back?: string; page_ref?: string }>;
        mcqs?: Array<{
          question?: string;
          options?: string[];
          correct_answer?: string;
          explanation?: string;
          page_ref?: string;
          difficulty?: string;
        }>;
      }>(result.text);

      return res.json({
        mode: 'quiz_flashcards',
        title: parsed.title || `${prompt || docNames[0] || 'Study'} Active Recall Pack`,
        model: result.model,
        sources_json: collected.sources,
        flashcards: (Array.isArray(parsed.flashcards) ? parsed.flashcards : []).map((f) => ({
          front: String(f.front || ''),
          back: String(f.back || ''),
          page_ref: String(f.page_ref || ''),
        })),
        mcqs: (Array.isArray(parsed.mcqs) ? parsed.mcqs : []).map((q) => ({
          question: String(q.question || ''),
          options: Array.isArray(q.options) ? q.options.map(String) : [],
          correct_answer: String(q.correct_answer || ''),
          explanation: String(q.explanation || ''),
          page_ref: String(q.page_ref || ''),
          difficulty: String(q.difficulty || 'Medium'),
        })),
      });
    }

    const built = buildStudioPrompt(mode, {
      educationLevel: user.education_level || 'Undergraduate',
      language,
      docNames,
      contextText: collected.contextText,
      hasMultimodal: collected.attachments.length > 0,
      prompt,
    });

    const result = await generateChatCompletionFull(
      [
        { role: 'system', content: built.system },
        { role: 'user', content: built.user },
      ],
      {
        model,
        thinkingLevel,
        attachments: collected.attachments,
      }
    );

    const { content, followUps } = parseFollowUps(result.text);
    res.json({
      mode,
      title: prompt || docNames[0] || 'Study Guide',
      model: result.model,
      content,
      follow_ups: followUps,
      sources_json: collected.sources,
    });
  } catch (err) {
    const e = handleLLMError(err);
    sendError(res, e.status, e.detail);
  }
});

// ==================== ONE-CLICK PDF EXPORT ====================

router.post('/studio/export-pdf', requireAuth, async (req: AuthedRequest, res) => {
  const title = String(req.body?.title || 'Studymate-AI Study Guide').trim().slice(0, 140);
  const subtitle = String(req.body?.subtitle || `Exported from Studymate-AI • ${new Date().toISOString().slice(0, 10)}`);
  const content = String(req.body?.content || '').trim();
  if (!content) return sendError(res, 400, 'Content is required for PDF export.');

  // Convert markdown gently into clean readable lines for PDFKit
  const lines = content
    .replace(/<followups>[\s\S]*?<\/followups>/gi, '')
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/\$\$/g, '')
    .split('\n');

  try {
    const buffer = await buildPdfBuffer(title, subtitle, lines);
    const filename = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'studymate_notes'}.pdf`;
    sendPdf(res, filename, buffer);
  } catch (err) {
    sendError(res, 500, err instanceof Error ? err.message : 'Failed to generate PDF.');
  }
});

// ==================== ONE-CLICK DOCX EXPORT ====================

router.post('/studio/export-docx', requireAuth, async (req: AuthedRequest, res) => {
  const title = String(req.body?.title || 'StudyMate AI Notes').trim().slice(0, 140);
  const subtitle = String(req.body?.subtitle || `Exported from StudyMate AI • ${new Date().toISOString().slice(0, 10)}`);
  const content = String(req.body?.content || '').trim();
  if (!content) return sendError(res, 400, 'Content is required for DOCX export.');

  try {
    const buffer = await buildDocxBuffer(title, subtitle, content);
    const safeName = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'studymate_notes'}.docx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.send(buffer);
  } catch (err) {
    sendError(res, 500, err instanceof Error ? err.message : 'Failed to generate DOCX.');
  }
});

// ==================== ONE-CLICK TXT EXPORT ====================

router.post('/studio/export-txt', requireAuth, (req: AuthedRequest, res) => {
  const title = String(req.body?.title || 'StudyMate AI Notes').trim().slice(0, 140);
  const content = String(req.body?.content || '').trim();
  if (!content) return sendError(res, 400, 'Content is required for TXT export.');

  const plain = `${title}\n${'='.repeat(Math.min(title.length, 60))}\n\n${content
    .replace(/<followups>[\s\S]*?<\/followups>/gi, '')
    .replace(/\*\*/g, '')
    .replace(/__/g, '')
    .replace(/```[a-zA-Z0-9_-]*\n?/g, '')
    .replace(/```/g, '')}`;
  const safeName = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'studymate_notes'}.txt`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.send(plain);
});

export default router;
