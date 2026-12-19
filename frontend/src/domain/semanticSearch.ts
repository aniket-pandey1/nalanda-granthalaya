import type { Book } from '../schemas';
import type { EnrichedBook } from './catalogQuery';

const CONCEPT_CLUSTERS: ReadonlyArray<{ label: string; terms: ReadonlyArray<string> }> = [
  {
    label: 'Science & Discovery',
    terms: ['science', 'scientific', 'scientist', 'scientists', 'research', 'experiment', 'laboratory', 'physics', 'discovery'],
  },
  {
    label: 'Space & Aerospace',
    terms: ['space', 'aerospace', 'isro', 'rocket', 'rocketry', 'satellite', 'missile', 'kalam', 'drdo', 'rameswaram', 'aviation'],
  },
  {
    label: 'Inspiring Biographies',
    terms: ['biography', 'autobiography', 'memoir', 'life', 'journey', 'inspiring', 'inspiration', 'inspirational', 'dream', 'perseverance'],
  },
  {
    label: 'India & Heritage',
    terms: ['india', 'indian', 'bharat', 'hindustan', 'subcontinent', 'nation', 'heritage', 'civilization', 'culture'],
  },
  {
    label: 'History & 1947',
    terms: ['history', 'historical', 'independence', 'freedom', '1947', 'partition', 'colonial', 'ancient', 'empire', 'past'],
  },
  {
    label: 'Philosophy & Wisdom',
    terms: ['philosophy', 'wisdom', 'ethics', 'moral', 'virtue', 'dharma', 'neeti', 'thought', 'reflection', 'meditation'],
  },
  {
    label: 'Statecraft & Economics',
    terms: ['politics', 'governance', 'statecraft', 'economics', 'strategy', 'administration', 'policy', 'kautilya', 'maurya', 'king'],
  },
  {
    label: 'Leadership & Growth',
    terms: ['leadership', 'management', 'discipline', 'success', 'principles', 'mentor', 'character', 'growth'],
  },
  {
    label: 'Poetry & Mystic Verse',
    terms: ['poetry', 'poet', 'verse', 'poems', 'lyric', 'song', 'devotional', 'mystic', 'tagore', 'nobel', 'bengali'],
  },
  {
    label: 'Fiction & Storytelling',
    terms: ['fiction', 'novel', 'novels', 'tale', 'tales', 'narrative', 'literary', 'short-stories'],
  },
  {
    label: 'Literary Classics',
    terms: ['classic', 'classics', 'timeless', 'canonical', 'masterpiece', 'literature'],
  },
  {
    label: 'Rural India & Hindi',
    terms: ['rural', 'village', 'farmer', 'peasant', 'poverty', 'debt', 'struggle', 'agrarian', 'hindi', 'premchand', 'hori'],
  },
  {
    label: 'Malgudi & Warm Humor',
    terms: ['small-town', 'malgudi', 'nostalgia', 'humor', 'humour', 'everyday', 'narayan', 'south-india', 'comedy'],
  },
  {
    label: 'Software Engineering',
    terms: ['computer', 'computing', 'software', 'programming', 'code', 'coding', 'developer', 'engineering'],
  },
  {
    label: 'Java & JVM Craft',
    terms: ['java', 'jvm', 'object-oriented', 'patterns', 'design-patterns', 'generics', 'concurrency', 'bloch'],
  },
  {
    label: 'Web & JavaScript',
    terms: ['javascript', 'typescript', 'web', 'browser', 'frontend', 'dom', 'async', 'ecmascript', 'react'],
  },
  {
    label: 'Distributed Data Systems',
    terms: ['database', 'databases', 'data', 'distributed', 'systems', 'consensus', 'replication', 'streaming', 'kleppmann', 'storage', 'backend'],
  },
  {
    label: 'Algorithms & CS Theory',
    terms: ['algorithm', 'algorithms', 'data-structures', 'graph', 'sorting', 'dynamic', 'complexity', 'math', 'mathematics', 'clrs', 'theory'],
  },
  {
    label: 'System Architecture',
    terms: ['architecture', 'scalability', 'reliability', 'fault-tolerant', 'system-design', 'microservices', 'cloud'],
  },
  {
    label: 'Conflict & Humanity',
    terms: ['war', 'conflict', 'border', 'punjab', 'tragedy', 'humanity', 'train', 'division', 'refugee'],
  },
];

const CLUSTER_TERM_SETS = CONCEPT_CLUSTERS.map((cluster) => new Set(cluster.terms));

function tokenizeForEmbedding(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}-]+/gu, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2)
    .map((token) => {
      if (token.length > 4 && token.endsWith('s') && !token.endsWith('ss')) {
        return token.slice(0, -1);
      }
      return token;
    });
}

function djb2Hash(word: string): number {
  let hash = 5381;
  const maxLen = Math.min(word.length, 32);
  for (let i = 0; i < maxLen; i += 1) {
    hash = (hash * 33 + word.charCodeAt(i)) % 2147483647;
  }
  return hash;
}

export function computeSemanticVector(text: string): number[] {
  const vec = new Array<number>(64).fill(0);
  const words = tokenizeForEmbedding(text);

  for (const word of words) {
    for (let i = 0; i < CLUSTER_TERM_SETS.length; i += 1) {
      const termSet = CLUSTER_TERM_SETS[i];
      if (termSet?.has(word)) {
        vec[i] = (vec[i] ?? 0) + 2.5;
      }
    }
    const bucket = 20 + (djb2Hash(word) % 44);
    vec[bucket] = (vec[bucket] ?? 0) + 1.0;
  }

  let normSq = 0;
  for (let i = 0; i < 64; i += 1) {
    const val = vec[i] ?? 0;
    normSq += val * val;
  }
  if (normSq > 0) {
    const norm = Math.sqrt(normSq);
    for (let i = 0; i < 64; i += 1) {
      vec[i] = Number(((vec[i] ?? 0) / norm).toFixed(6));
    }
  }
  return vec;
}

export function cosineSimilarity(a: ReadonlyArray<number>, b: ReadonlyArray<number>): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function extractMatchingConcepts(query: string): string[] {
  const tokens = tokenizeForEmbedding(query);
  const matched = new Set<string>();
  for (const token of tokens) {
    for (let i = 0; i < CONCEPT_CLUSTERS.length; i += 1) {
      const termSet = CLUSTER_TERM_SETS[i];
      const cluster = CONCEPT_CLUSTERS[i];
      if (termSet && cluster && termSet.has(token)) {
        matched.add(cluster.label);
      }
    }
  }
  return [...matched];
}

export function buildBookSemanticCorpus(book: Book): string {
  return [
    book.title,
    ...book.authors,
    ...book.genres,
    ...book.tags,
    ...(book.concept_tags ?? []),
    ...(book.concept_tags ?? []),
    book.synopsis,
    book.language,
  ]
    .filter(Boolean)
    .join(' ');
}

export interface SemanticSearchHit {
  summary: EnrichedBook;
  score: number;
  matchedConcepts: string[];
}

export function rankCatalogSemantically(
  query: string,
  summaries: EnrichedBook[],
  limit = 24,
  minScore = 0.08
): SemanticSearchHit[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const queryVec = computeSemanticVector(trimmed);
  const queryConcepts = extractMatchingConcepts(trimmed);
  const queryTokens = new Set(tokenizeForEmbedding(trimmed));

  const scored: SemanticSearchHit[] = [];
  for (const summary of summaries) {
    if (summary.book.is_archived) continue;
    const corpus = buildBookSemanticCorpus(summary.book);
    const bookVec = computeSemanticVector(corpus);
    const vecSim = cosineSimilarity(queryVec, bookVec);

    const corpusTokens = new Set(tokenizeForEmbedding(corpus));
    let overlapCount = 0;
    for (const token of queryTokens) {
      if (corpusTokens.has(token)) overlapCount += 1;
    }
    const lexicalBonus = queryTokens.size > 0 ? (overlapCount / queryTokens.size) * 0.25 : 0;
    const score = Number((vecSim + lexicalBonus).toFixed(4));

    if (score >= minScore) {
      const bookConceptLabels = CONCEPT_CLUSTERS.filter((_, idx) => (bookVec[idx] ?? 0) > 0).map(
        (c) => c.label
      );
      const sharedConcepts = queryConcepts.filter((label) => bookConceptLabels.includes(label));
      scored.push({
        summary,
        score,
        matchedConcepts: sharedConcepts.length > 0 ? sharedConcepts : bookConceptLabels.slice(0, 2),
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export const SEMANTIC_EXAMPLE_QUERIES = [
  'inspiring stories of Indian scientists',
  'fault-tolerant distributed databases and consensus',
  '1947 partition historical novel',
  'ancient statecraft and ethical leadership',
] as const;
