import type { AuthorityTerm, BookRelation, BookRelationType } from '../schemas/index.ts';
import type { EnrichedBook } from './catalogQuery.ts';

export interface KnowledgeGraphNode {
  id: string;
  label: string;
  kind: 'book' | 'author' | 'genre' | 'authority' | 'exam';
  book?: EnrichedBook;
}

export interface KnowledgeGraphEdge {
  from: string;
  to: string;
  relation: BookRelationType | 'authored' | 'classified_in' | 'prepares_for' | 'same_work';
  note: string;
  weight: number;
}

export interface KnowledgeNeighborhood {
  center: KnowledgeGraphNode;
  nodes: KnowledgeGraphNode[];
  edges: KnowledgeGraphEdge[];
}

export interface GroundedRagAnswer {
  query: string;
  answer: string;
  citations: Array<{
    bookId: string;
    title: string;
    authors: string[];
    callNumber: string;
    reason: string;
  }>;
  graphPaths: string[];
}

const RELATION_LABELS: Record<string, string> = {
  prerequisite: 'Prerequisite Reading',
  sequel: 'Sequel',
  cites: 'Cites / Builds On',
  thematic_companion: 'Thematic Companion',
  translation_of: 'Translation / Edition',
  same_work: 'Same FRBR Work',
  authored: 'Authored By',
  classified_in: 'Subject Area',
  prepares_for: 'Exam Track',
};

export function formatRelationLabel(rel: string): string {
  return RELATION_LABELS[rel] ?? rel.replace(/_/g, ' ');
}

/**
 * Builds a bounded 1-hop + 2-hop catalog neighborhood around a book or topic
 * from explicit `book_relations`, shared authors, FRBR `work_group_id`, genres, and exam tracks.
 */
export function buildBookNeighborhood(
  bookId: string,
  catalog: EnrichedBook[],
  relations: BookRelation[],
  authorityTerms: AuthorityTerm[] = []
): KnowledgeNeighborhood | null {
  const byId = new Map(catalog.map((e) => [e.book.id, e]));
  const centerItem = byId.get(bookId);
  if (!centerItem) return null;

  const nodes = new Map<string, KnowledgeGraphNode>();
  const edges: KnowledgeGraphEdge[] = [];
  const centerNode: KnowledgeGraphNode = {
    id: `book:${centerItem.book.id}`,
    label: centerItem.book.title,
    kind: 'book',
    book: centerItem,
  };
  nodes.set(centerNode.id, centerNode);

  for (const author of centerItem.book.authors) {
    const authorId = `author:${author.toLowerCase()}`;
    nodes.set(authorId, { id: authorId, label: author, kind: 'author' });
    edges.push({
      from: authorId,
      to: centerNode.id,
      relation: 'authored',
      note: `Author of ${centerItem.book.title}`,
      weight: 1,
    });
  }

  for (const genre of centerItem.book.genres.slice(0, 2)) {
    const genreId = `genre:${genre.toLowerCase()}`;
    nodes.set(genreId, { id: genreId, label: genre, kind: 'genre' });
    edges.push({
      from: centerNode.id,
      to: genreId,
      relation: 'classified_in',
      note: genre,
      weight: 0.7,
    });
  }

  for (const track of centerItem.book.exam_tracks ?? []) {
    const examId = `exam:${track.toLowerCase()}`;
    nodes.set(examId, { id: examId, label: track, kind: 'exam' });
    edges.push({
      from: centerNode.id,
      to: examId,
      relation: 'prepares_for',
      note: `${track} preparation track`,
      weight: 0.8,
    });
  }

  // Explicit knowledge graph edges
  for (const rel of relations) {
    if (rel.source_book_id !== bookId && rel.target_book_id !== bookId) continue;
    const otherId = rel.source_book_id === bookId ? rel.target_book_id : rel.source_book_id;
    const other = byId.get(otherId);
    if (!other) continue;
    const otherNodeId = `book:${other.book.id}`;
    if (!nodes.has(otherNodeId)) {
      nodes.set(otherNodeId, {
        id: otherNodeId,
        label: other.book.title,
        kind: 'book',
        book: other,
      });
    }
    edges.push({
      from: `book:${rel.source_book_id}`,
      to: `book:${rel.target_book_id}`,
      relation: rel.relation_type,
      note: rel.notes || formatRelationLabel(rel.relation_type),
      weight: rel.weight,
    });
  }

  // FRBR work siblings & shared-author neighbors
  for (const candidate of catalog) {
    if (candidate.book.id === bookId || candidate.book.is_archived) continue;
    const nodeId = `book:${candidate.book.id}`;
    if (
      centerItem.book.work_group_id &&
      candidate.book.work_group_id === centerItem.book.work_group_id
    ) {
      if (!nodes.has(nodeId)) {
        nodes.set(nodeId, { id: nodeId, label: candidate.book.title, kind: 'book', book: candidate });
      }
      edges.push({
        from: centerNode.id,
        to: nodeId,
        relation: 'same_work',
        note: `Alternate ${candidate.book.format} / edition in same FRBR work`,
        weight: 0.98,
      });
      continue;
    }

    const sharesAuthor = candidate.book.authors.some((a) =>
      centerItem.book.authors.some((ca) => ca.toLowerCase() === a.toLowerCase())
    );
    if (sharesAuthor && !nodes.has(nodeId)) {
      nodes.set(nodeId, { id: nodeId, label: candidate.book.title, kind: 'book', book: candidate });
      edges.push({
        from: centerNode.id,
        to: nodeId,
        relation: 'authored',
        note: 'Shared author',
        weight: 0.85,
      });
    }
  }

  // Matching Authority terms
  const haystack = `${centerItem.book.title} ${centerItem.book.authors.join(' ')} ${centerItem.book.genres.join(' ')} ${centerItem.book.tags.join(' ')}`.toLowerCase();
  for (const term of authorityTerms) {
    const allTerms = [term.authorized_term, term.variant_term, ...(term.see_also ?? [])];
    const matched = allTerms.some((t) => haystack.includes(t.toLowerCase()));
    if (matched) {
      const authId = `authority:${term.id}`;
      nodes.set(authId, { id: authId, label: term.authorized_term, kind: 'authority' });
      edges.push({
        from: centerNode.id,
        to: authId,
        relation: 'classified_in',
        note: `${term.term_type} authority (${term.variant_term})`,
        weight: 0.82,
      });
    }
  }

  return {
    center: centerNode,
    nodes: [...nodes.values()],
    edges,
  };
}

/**
 * Deterministic Knowledge-Graph-grounded Q&A ("Ask the Collection") that answers
 * strictly from verified catalog metadata, authority synonyms, and graph edges —
 * preventing hallucinated bibliographic claims.
 */
export function answerQuestionFromCollectionGraph(
  query: string,
  catalog: EnrichedBook[],
  relations: BookRelation[],
  authorityTerms: AuthorityTerm[] = []
): GroundedRagAnswer {
  const cleanQuery = query.trim();
  const normalized = cleanQuery.toLowerCase();
  const expandedTokens = new Set(
    normalized
      .split(/[\s,.;:?!/()-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
  );

  const matchedAuthority: AuthorityTerm[] = [];
  for (const term of authorityTerms) {
    const termsLower = [term.authorized_term, term.variant_term, ...(term.see_also ?? [])].map((s) =>
      s.toLowerCase()
    );
    if (termsLower.some((t) => normalized.includes(t) || expandedTokens.has(t))) {
      matchedAuthority.push(term);
      termsLower.forEach((t) => {
        t.split(/\s+/).forEach((part) => {
          if (part.length >= 2) expandedTokens.add(part);
        });
      });
    }
  }

  const scored = catalog
    .filter((item) => !item.book.is_archived)
    .map((item) => {
      const b = item.book;
      const fields = [
        b.title,
        b.authors.join(' '),
        b.genres.join(' '),
        b.tags.join(' '),
        (b.concept_tags ?? []).join(' '),
        (b.mood_tags ?? []).join(' '),
        (b.exam_tracks ?? []).join(' '),
        b.synopsis,
        b.translit_search ?? '',
      ]
        .join(' ')
        .toLowerCase();

      let score = 0;
      const reasons: string[] = [];
      for (const token of expandedTokens) {
        if (b.title.toLowerCase().includes(token) || (b.translit_search ?? '').toLowerCase().includes(token)) {
          score += 5;
        }
        if (b.authors.some((a) => a.toLowerCase().includes(token))) {
          score += 4;
          if (!reasons.includes('Author match')) reasons.push('Author match');
        }
        if (fields.includes(token)) {
          score += 2;
        }
      }
      if ((b.exam_tracks ?? []).some((e) => normalized.includes(e.toLowerCase()))) {
        score += 6;
        reasons.push(`Exam track: ${(b.exam_tracks ?? []).join(', ')}`);
      }
      if (reasons.length === 0 && score > 0) {
        reasons.push(`Subject & synopsis relevance (${b.genres[0] ?? 'Catalog'})`);
      }
      return { item, score, reason: reasons.join(' · ') };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.item.availableCopies - a.item.availableCopies);

  const topMatches = scored.slice(0, 4);
  if (topMatches.length === 0) {
    return {
      query: cleanQuery,
      answer:
        'No verified titles in the current Nalanda catalog matched those terms directly. Try broader subject keywords, author aliases (e.g., Kautilya/Chanakya), or exam tracks (UPSC, GATE CS, UGC-NET).',
      citations: [],
      graphPaths: [],
    };
  }

  const byId = new Map(catalog.map((e) => [e.book.id, e]));
  const graphPaths: string[] = [];
  for (const match of topMatches) {
    for (const rel of relations) {
      if (rel.source_book_id === match.item.book.id || rel.target_book_id === match.item.book.id) {
        const src = byId.get(rel.source_book_id)?.book.title;
        const dst = byId.get(rel.target_book_id)?.book.title;
        if (src && dst) {
          const line = `${src} —[${formatRelationLabel(rel.relation_type)}]→ ${dst}${rel.notes ? ` (${rel.notes})` : ''}`;
          if (!graphPaths.includes(line)) graphPaths.push(line);
        }
      }
    }
  }

  const lead = topMatches[0]!;
  const availableNote =
    lead.item.availableCopies > 0
      ? `${lead.item.availableCopies} copy currently available at ${lead.item.book.call_number}`
      : `all physical copies checked out (${lead.item.waitlistCount} waiting)`;

  const authorityNote =
    matchedAuthority.length > 0
      ? ` Resolved controlled authority terms: ${matchedAuthority.map((a) => `${a.authorized_term} [${a.variant_term}, ${(a.see_also ?? []).slice(0, 2).join(', ')}]`).join('; ')}.`
      : '';

  const answer = `Found ${scored.length} verified holding(s) grounded in the catalog graph. Top recommendation: "${lead.item.book.title}" by ${lead.item.book.authors.join(', ')} (${availableNote}).${authorityNote} ${graphPaths.length > 0 ? `Connected graph paths link this work to ${graphPaths.length} related shelf resource(s).` : ''}`;

  return {
    query: cleanQuery,
    answer: answer.trim(),
    citations: topMatches.map((m) => ({
      bookId: m.item.book.id,
      title: m.item.book.title,
      authors: m.item.book.authors,
      callNumber: m.item.book.call_number,
      reason: m.reason,
    })),
    graphPaths: graphPaths.slice(0, 4),
  };
}
