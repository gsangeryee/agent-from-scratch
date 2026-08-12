// EP06 — choose complete, task-relevant turns instead of dumping all history.
type ContextMessage = {
  role: string;
  content?: string | null;
  tool_calls?: unknown[];
  tool_call_id?: string;
};

type Turn<T> = { index: number; messages: T[] };

function text(messages: ContextMessage[]): string {
  return messages
    .map((message) => `${message.content ?? ""} ${JSON.stringify(message.tool_calls ?? "")}`)
    .join(" ")
    .toLowerCase();
}

function terms(value: string): Set<string> {
  const text = value.toLowerCase();
  const words = text.match(/[a-z0-9_./:-]{3,}/g) ?? [];
  const pairs = (text.match(/\p{Script=Han}+/gu) ?? []).flatMap((part) => {
    const chars = [...part];
    return chars.slice(0, -1).map((char, index) => char + chars[index + 1]);
  });
  return new Set([...words, ...pairs]);
}

function relevance<T extends ContextMessage>(turn: Turn<T>, query: Set<string>): number {
  const haystack = text(turn.messages);
  return [...query].filter((term) => haystack.includes(term)).length;
}

export function selectContext<T extends ContextMessage>(messages: T[], maxTurns: number): T[] {
  const firstUser = messages.findIndex((message) => message.role === "user");
  if (firstUser < 0) return messages;

  const prefix = messages.slice(0, firstUser);
  const turns: Turn<T>[] = [];

  for (const message of messages.slice(firstUser)) {
    if (message.role === "user") turns.push({ index: turns.length, messages: [] });
    turns.at(-1)!.messages.push(message);
  }

  if (turns.length <= maxTurns) return messages;

  const current = turns.at(-1)!;
  const query = terms(text(current.messages));
  const selected = turns
    .slice(0, -1)
    .sort((a, b) => relevance(b, query) - relevance(a, query) || b.index - a.index)
    .slice(0, maxTurns - 1)
    .concat(current)
    .sort((a, b) => a.index - b.index);

  return [...prefix, ...selected.flatMap((turn) => turn.messages)];
}
