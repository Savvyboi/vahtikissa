import { readFile } from 'node:fs/promises';

export const policyPath = 'etl/config/editorial.json';

export function parsePolicy(text) {
  const { suppress, reviews } = JSON.parse(text);
  const keys = ['gifts', 'interests', 'lobbying', 'ai'];
  if (!suppress || Object.keys(suppress).length !== keys.length ||
      keys.some(key => !Array.isArray(suppress[key]) || suppress[key].some(id => typeof id !== 'string' || !id.trim()))) {
    throw new Error('Invalid editorial suppression list');
  }
  if (!reviews || typeof reviews !== 'object' || Array.isArray(reviews)) throw new Error('Invalid review table');
  for (const [file, review] of Object.entries(reviews)) {
    if (!/^[a-f0-9]{64}\.json$/u.test(file) || review?.human_reviewed !== true ||
        typeof review.reviewer !== 'string' || !review.reviewer.trim() || !Number.isFinite(Date.parse(review.reviewed_at))) {
      throw new Error('Invalid editorial review for ' + file);
    }
  }
  return { suppress, reviews };
}

export async function readPolicy() {
  return parsePolicy(await readFile(new URL('../config/editorial.json', import.meta.url), 'utf8'));
}

export function publicInfluence(snapshot, policy) {
  const output = { ...snapshot };
  for (const key of ['gifts', 'interests', 'lobbying']) {
    const hidden = new Set(policy.suppress[key]);
    output[key] = snapshot[key].filter(row => !hidden.has(row.id));
  }
  if (output.gifts.length === snapshot.gifts.length && output.interests.length === snapshot.interests.length &&
      output.lobbying.length === snapshot.lobbying.length) return snapshot;
  const targetIds = new Set(output.lobbying.flatMap(row => row.targetIds));
  output.targets = snapshot.targets.filter(row => targetIds.has(row.id));
  output.counts = {
    gifts: output.gifts.length,
    giftValue: Math.round(output.gifts.reduce((sum, row) => sum + (row.amount ?? 0), 0)),
    interests: output.interests.filter(row => row.declared).length,
    lobbying: output.lobbying.reduce((sum, row) => sum + row.targetIds.length, 0),
    lobbyingTopics: output.lobbying.length,
    actors: new Set(output.lobbying.map(row => row.companyId)).size
  };
  return output;
}

export function publicInsights(index, policy) {
  const hidden = new Set(policy.suppress.ai);
  for (const [kind, entries] of Object.entries(index.records)) {
    for (const [id, entry] of Object.entries(entries)) {
      if (hidden.has(kind + ':' + id) || hidden.has(entry.file)) {
        delete entries[id];
        continue;
      }
      const review = policy.reviews[entry.file];
      Object.assign(entry, { ai_generated: true, human_reviewed: Boolean(review),
        reviewer: review?.reviewer ?? null, reviewed_at: review?.reviewed_at ?? null });
    }
  }
  return index;
}
