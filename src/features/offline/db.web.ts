// The web keeps offline bookkeeping in memory only (see persister.web.ts).
const memory = new Map<string, string>();

export const readValue = async (key: string) => memory.get(key) ?? null;
export const writeValue = async (key: string, value: string) => {
  memory.set(key, value);
};
export const deleteValue = async (key: string) => {
  memory.delete(key);
};
