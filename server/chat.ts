import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import type { Request, Response } from 'express';
import { getNode } from '../shared/graphOps';
import { ChatRequestSchema, type ChatAction, type ChatMessage, type ChatPart, type ChatStreamEvent } from '../shared/types';
import { writeGraph } from './graphStore';
import { hashText, serializeMap } from './mapContext';
import { SYSTEM_PROMPT } from './prompt';
import { loadSession, saveSession, type Session } from './sessions';
import { runTool, TOOLS } from './tools';

type BetaMessageParam = Anthropic.Beta.Messages.BetaMessageParam;
type BetaContentBlock = Anthropic.Beta.Messages.BetaContentBlock;
type BetaToolResultBlockParam = Anthropic.Beta.Messages.BetaToolResultBlockParam;

export const MODEL = 'claude-sonnet-5-5';
const MAX_ROUNDS = 8; // tool-use round trips per user message
const inflight = new Set<string>();

let client: Anthropic | null = null;
function getClient(): Anthropic {
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return client;
}

export const hasApiKey = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

/**
 * After a mid-output server-side fallback, the declined model's partial thinking and
 * tool_use blocks before the last `fallback` block must not be echoed back; the
 * `fallback` block itself stays where it appeared.
 */
function echoableContent(content: BetaContentBlock[]): BetaContentBlock[] {
  let last = -1;
  content.forEach((b, i) => {
    if (b.type === 'fallback') last = i;
  });
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || b.type === 'text');
}

function toolUsesToRun(content: BetaContentBlock[]) {
  let last = -1;
  content.forEach((b, i) => {
    if (b.type === 'fallback') last = i;
  });
  return content.filter((b, i): b is Anthropic.Beta.Messages.BetaToolUseBlock => i > last && b.type === 'tool_use');
}

function stripThinking(transcript: BetaMessageParam[]): BetaMessageParam[] {
  return transcript.map((m) => {
    if (m.role !== 'assistant' || typeof m.content === 'string') return m;
    return { ...m, content: m.content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking') };
  });
}

const hasThinking = (transcript: BetaMessageParam[]) =>
  transcript.some(
    (m) => m.role === 'assistant' && typeof m.content !== 'string' && m.content.some((b) => b.type === 'thinking' || b.type === 'redacted_thinking'),
  );

function friendlyError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return 'The Anthropic API rejected the key. Check ANTHROPIC_API_KEY in .env and restart the server.';
  if (err instanceof Anthropic.PermissionDeniedError) return "This API key doesn't have access to the model. Check your Anthropic Console settings.";
  if (err instanceof Anthropic.NotFoundError) return `The model ${MODEL} wasn't found for this API key.`;
  if (err instanceof Anthropic.RateLimitError) return 'Rate limited by the Anthropic API. Wait a moment and try again.';
  if (err instanceof Anthropic.BadRequestError) return `The API rejected the request: ${err.message}`;
  if (err instanceof Anthropic.APIError && err.status === 529) return 'Claude is overloaded right now. Try again in a minute.';
  if (err instanceof Anthropic.InternalServerError) return 'The Anthropic API had a temporary problem. Please try again.';
  if (err instanceof Anthropic.APIError) return `Anthropic API error (${err.status ?? 'network'}): ${err.message}`;
  if (err instanceof Error) return err.message;
  return 'Something went wrong while talking to Claude.';
}

export async function handleChat(req: Request, res: Response) {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat request', issues: parsed.error.issues.slice(0, 5) });
    return;
  }
  const body = parsed.data;
  if (!hasApiKey()) {
    res.status(503).json({ error: 'No Anthropic API key found. Add ANTHROPIC_API_KEY to the .env file and restart `npm run dev`.' });
    return;
  }
  if (inflight.has(body.sessionId)) {
    res.status(409).json({ error: 'Claude is still answering the previous message in this chat.' });
    return;
  }
  inflight.add(body.sessionId);

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const abort = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abort.abort();
  });
  const send = (event: ChatStreamEvent) => {
    if (!res.writableEnded && !res.destroyed) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  const ping = setInterval(() => {
    if (!res.writableEnded) res.write(': ping\n\n');
  }, 15000);

  let session: Session | null = null;
  const assistant: ChatMessage = { id: randomUUID(), role: 'assistant', parts: [], createdAt: new Date().toISOString() };
  const appendText = (text: string) => {
    const last = assistant.parts[assistant.parts.length - 1];
    if (last?.type === 'text') last.text += text;
    else assistant.parts.push({ type: 'text', text });
  };
  const pushAction = (action: ChatAction) => assistant.parts.push({ type: 'action', action } satisfies ChatPart);

  try {
    // 1. The client's graph is the source of truth at send time.
    const graph = await writeGraph(body.graph);
    session = await loadSession(body.sessionId);

    // 2. Build this turn's user message: map (only when changed), focus, then the question.
    const mapText = serializeMap(graph);
    const mapHash = hashText(mapText);
    const focusNode = body.focusNodeId ? getNode(graph, body.focusNodeId) : undefined;
    const blocks: Anthropic.Beta.Messages.BetaTextBlockParam[] = [
      {
        type: 'text',
        text: session.lastMapHash === mapHash ? '<current_map unchanged="true">The map is the same as the last full map you saw, plus any changes you made with tools.</current_map>' : mapText,
      },
    ];
    if (focusNode) {
      blocks.push({ type: 'text', text: `<focus>The user has the bubble "${focusNode.label}" (id: ${focusNode.id}) selected.</focus>` });
    }
    blocks.push({ type: 'text', text: body.message });
    session.transcript.push({ role: 'user', content: blocks });
    session.lastMapHash = mapHash;
    session.messages.push({
      id: randomUUID(),
      role: 'user',
      parts: [{ type: 'text', text: body.message }],
      createdAt: new Date().toISOString(),
      ...(focusNode ? { focus: { id: focusNode.id, label: focusNode.label } } : {}),
    });

    send({ type: 'start', messageId: assistant.id });

    // 3. Streaming tool-use loop.
    let retriedWithoutThinking = false;
    let jsonRetries = 0;
    for (let round = 0; round < MAX_ROUNDS; round++) {
      let message: Anthropic.Beta.Messages.BetaMessage;
      let breakBeforeText = assistant.parts.length > 0;
      try {
        const stream = getClient().beta.messages.stream(
          {
            model: MODEL,
            max_tokens: 64000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            thinking: { type: 'adaptive' },
            output_config: { effort: 'medium' },
            cache_control: { type: 'ephemeral' },
            system: SYSTEM_PROMPT,
            tools: TOOLS,
            messages: session.transcript,
          },
          { signal: abort.signal },
        );
        for await (const event of stream) {
          if (event.type === 'content_block_start') {
            const t = event.content_block.type;
            if (t === 'thinking' || t === 'redacted_thinking') send({ type: 'status', status: 'thinking' });
            else if (t === 'text') send({ type: 'status', status: 'writing' });
            else if (t === 'tool_use') send({ type: 'status', status: 'tool', tool: event.content_block.name });
          } else if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            let text = event.delta.text;
            if (breakBeforeText && text) {
              const last = assistant.parts[assistant.parts.length - 1];
              if (last?.type === 'text' && last.text.trim()) text = `\n\n${text}`;
              breakBeforeText = false;
            }
            appendText(text);
            send({ type: 'text', text });
          }
        }
        message = await stream.finalMessage();
        jsonRetries = 0;
      } catch (err) {
        if (abort.signal.aborted) throw err;
        // Thinking blocks are bound to the conversation they came from. If the API
        // rejects the history, drop all thinking blocks once and retry.
        if (err instanceof Anthropic.BadRequestError && !retriedWithoutThinking && hasThinking(session.transcript)) {
          retriedWithoutThinking = true;
          session.transcript = stripThinking(session.transcript);
          round--;
          continue;
        }
        // Eagerly streamed tool input that can't be parsed at all, or a dropped
        // connection: re-issue the turn a couple of times.
        if (!(err instanceof Anthropic.APIError) && jsonRetries++ < 2) {
          round--;
          continue;
        }
        throw err;
      }

      if (message.stop_reason === 'refusal') {
        const note = `${assistant.parts.length ? '\n\n' : ''}_I can't help with that one. Try rephrasing the request._`;
        appendText(note);
        send({ type: 'text', text: note });
        break;
      }

      const toolUses = toolUsesToRun(message.content);
      if (message.stop_reason === 'max_tokens' && toolUses.length) {
        throw new Error('Claude ran out of room while preparing a map change. Please try again.');
      }

      session.transcript.push({ role: 'assistant', content: echoableContent(message.content) });

      if (message.stop_reason === 'pause_turn') continue;
      if (!toolUses.length) break;

      const results: BetaToolResultBlockParam[] = [];
      const touched: string[] = [];
      let version: number | undefined;
      for (const use of toolUses) {
        const outcome = await runTool(use.name, use.input);
        results.push({ type: 'tool_result', tool_use_id: use.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
        if (outcome.action) {
          pushAction(outcome.action);
          send({ type: 'action', action: outcome.action });
        }
        touched.push(...outcome.touchedIds);
        if (outcome.graphVersion !== undefined) version = outcome.graphVersion;
      }
      session.transcript.push({ role: 'user', content: results });
      if (version !== undefined) send({ type: 'graph_changed', version, touchedIds: touched });

      if (round === MAX_ROUNDS - 1) {
        const note = '\n\n_Stopped after several map changes in a row. Ask me to continue if needed._';
        appendText(note);
        send({ type: 'text', text: note });
      }
    }

    if (!assistant.parts.length) assistant.parts.push({ type: 'text', text: '_No response._' });
    session.messages.push(assistant);
    await saveSession(session);
    send({ type: 'done', message: assistant });
  } catch (err) {
    const stopped = abort.signal.aborted;
    if (!stopped) console.error('[chat] error:', err);
    assistant.status = stopped ? 'stopped' : 'error';
    if (!stopped) assistant.error = friendlyError(err);
    if (session) {
      session.messages.push(assistant);
      await saveSession(session).catch((e: unknown) => console.error('[chat] could not save session', e));
    }
    if (!stopped) send({ type: 'error', error: assistant.error ?? 'Unknown error', message: assistant });
  } finally {
    clearInterval(ping);
    inflight.delete(body.sessionId);
    if (!res.writableEnded) res.end();
  }
}
