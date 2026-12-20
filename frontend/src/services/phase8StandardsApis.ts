import type {
  PreservationObject,
  PurchaseOrder,
  RepositoryItem,
  SerialIssue,
} from '../schemas/index.ts';
import { diffDays, toISODate } from '../domain/dateUtils.ts';

export interface ClaimCandidate {
  targetType: 'PurchaseOrder' | 'SerialIssue';
  targetId: string;
  vendorId: string | null;
  reference: string;
  title: string;
  daysOverdue: number;
}

/**
 * FOLIO Orders / Serials Automated Overdue Claim Detector.
 */
export function identifyClaimableOrdersAndIssues(
  pos: PurchaseOrder[],
  issues: SerialIssue[],
  graceDays = 7,
  todayIso = new Date().toISOString().slice(0, 10)
): ClaimCandidate[] {
  const out: ClaimCandidate[] = [];
  for (const po of pos) {
    if (po.status === 'Ordered') {
      const createdDay = toISODate(po.created_at);
      const elapsed = diffDays(todayIso, createdDay);
      if (elapsed >= graceDays) {
        out.push({
          targetType: 'PurchaseOrder',
          targetId: po.id,
          vendorId: po.vendor_id,
          reference: po.po_number,
          title: po.title,
          daysOverdue: elapsed,
        });
      }
    }
  }
  for (const issue of issues) {
    if (issue.status === 'Expected') {
      const expDay = toISODate(issue.expected_date);
      const elapsed = diffDays(todayIso, expDay);
      if (elapsed >= graceDays) {
        out.push({
          targetType: 'SerialIssue',
          targetId: issue.id,
          vendorId: null,
          reference: `Vol.${issue.volume} Iss.${issue.issue_number}`,
          title: `Serial Issue Vol.${issue.volume} #${issue.issue_number}`,
          daysOverdue: elapsed,
        });
      }
    }
  }
  return out;
}

/**
 * Generates an ISO 9735 EDItEUR/EDIFACT EDI payload (`ORDERS` / `CLAIM` / `INVOIC`).
 */
export function buildEdifactOrderOrClaimMessage(
  kind: 'ORDERS' | 'CLAIM' | 'INVOIC',
  payload: {
    vendorCode: string;
    reference: string;
    title: string;
    quantity: number;
    unitPrice: number;
    currency: string;
  }
): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const msgType = kind === 'INVOIC' ? 'INVOIC:D:96A:UN:EAN008' : 'ORDERS:D:96A:UN:EAN008';
  const bgmCode = kind === 'CLAIM' ? '220+CLAIM' : kind === 'INVOIC' ? '380' : '220';
  const cleanTitle = payload.title.replace(/[+':?]/g, ' ').slice(0, 65);
  return [
    `UNA:+.? '`,
    `UNB+UNOC:3+NALANDA_LIB+${payload.vendorCode || 'VENDOR'}+${stamp}:1200+1'`,
    `UNH+1+${msgType}'`,
    `BGM+${bgmCode}+${payload.reference}+9'`,
    `DTM+137:${stamp}:102'`,
    `LIN+1++${payload.reference}:SA'`,
    `IMD+L+050+:::${cleanTitle}'`,
    `QTY+21:${Math.max(1, payload.quantity)}'`,
    `PRI+AAB:${payload.unitPrice.toFixed(2)}:::${payload.currency || 'INR'}'`,
    `UNT+8+1'`,
    `UNZ+1+1'`,
  ].join('\n');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a DataCite Schema v4.5 XML record for Institutional Repository datasets & theses.
 */
export function buildDataCite45Xml(item: RepositoryItem): string {
  const creatorsXml = item.authors
    .map((author, idx) => {
      const orcid = item.orcid_ids?.[idx];
      return `    <creator>
      <creatorName nameType="Personal">${escapeXml(author)}</creatorName>${orcid ? `\n      <nameIdentifier nameIdentifierScheme="ORCID" schemeURI="https://orcid.org">https://orcid.org/${escapeXml(orcid)}</nameIdentifier>` : ''}${item.ror_id ? `\n      <affiliation affiliationIdentifier="${escapeXml(item.ror_id)}" affiliationIdentifierScheme="ROR">${escapeXml(item.ror_name || item.department)}</affiliation>` : ''}
    </creator>`;
    })
    .join('\n');

  const relatedXml = [
    ...(item.scholix_links ?? []).map(
      (sl) =>
        `    <relatedIdentifier relatedIdentifierType="DOI" relationType="${escapeXml(sl.relationshipType)}">${escapeXml(sl.targetIdentifier)}</relatedIdentifier>`
    ),
    ...(item.swhid
      ? [
          `    <relatedIdentifier relatedIdentifierType="SWHID" relationType="IsSupplementedBy">${escapeXml(item.swhid)}</relatedIdentifier>`,
        ]
      : []),
  ].join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<resource xmlns="http://datacite.org/schema/kernel-4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://datacite.org/schema/kernel-4 https://schema.datacite.org/meta/kernel-4.5/metadata.xsd">
  <identifier identifierType="DOI">${escapeXml(item.doi || `10.5281/nalanda.${item.id.slice(0, 8)}`)}</identifier>
  <creators>
${creatorsXml}
  </creators>
  <titles>
    <title>${escapeXml(item.title)}</title>
  </titles>
  <publisher>${escapeXml(item.ror_name || 'Nalanda Institutional Repository')}</publisher>
  <publicationYear>${item.publication_year}</publicationYear>
  <resourceType resourceTypeGeneral="${item.item_type === 'Dataset' ? 'Dataset' : 'Text'}">${escapeXml(item.item_type)}</resourceType>
  <rightsList>
    <rights rightsURI="https://spdx.org/licenses/${escapeXml(item.license)}">${escapeXml(item.license)}</rights>
  </rightsList>
  <descriptions>
    <description descriptionType="Abstract">${escapeXml(item.abstract)}</description>
  </descriptions>${relatedXml ? `\n  <relatedIdentifiers>\n${relatedXml}\n  </relatedIdentifiers>` : ''}
</resource>`;
}

/**
 * Generates an OAIS-compliant Library of Congress METS XML preservation package.
 */
export function buildMetsXmlPackage(
  item: RepositoryItem,
  preservationObjs: PreservationObject[] = []
): string {
  const fileSec = preservationObjs
    .map(
      (po, i) => `      <mets:file ID="FILE_${i + 1}" MIMETYPE="${escapeXml(po.mime_type)}" SIZE="${po.byte_size}" CHECKSUM="${escapeXml(po.sha256_checksum)}" CHECKSUMTYPE="SHA-256">
        <mets:FLocat LOCTYPE="OTHER" OTHERLOCTYPE="STORAGE_PATH" xlink:href="${escapeXml(po.storage_path)}"/>
      </mets:file>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<mets:mets xmlns:mets="http://www.loc.gov/METS/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xlink="http://www.w3.org/1999/xlink" OBJID="${escapeXml(item.id)}" TYPE="${escapeXml(item.item_type)}">
  <mets:metsHdr CREATEDATE="${new Date().toISOString()}">
    <mets:agent ROLE="CREATOR" TYPE="ORGANIZATION">
      <mets:name>Nalanda Library OAIS Archival Pipeline</mets:name>
    </mets:agent>
  </mets:metsHdr>
  <mets:dmdSec ID="DMD_1">
    <mets:mdWrap MDTYPE="DC">
      <mets:xmlData>
        <dc:title>${escapeXml(item.title)}</dc:title>
        <dc:creator>${escapeXml(item.authors.join('; '))}</dc:creator>
        <dc:identifier>${escapeXml(item.doi || item.id)}</dc:identifier>
        <dc:rights>${escapeXml(item.license)}</dc:rights>
      </mets:xmlData>
    </mets:mdWrap>
  </mets:dmdSec>
  <mets:fileSec>
    <mets:fileGrp USE="PRESERVATION_MASTER">
${fileSec || `      <mets:file ID="FILE_1" MIMETYPE="application/pdf"><mets:FLocat LOCTYPE="URL" xlink:href="${escapeXml(item.file_url)}"/></mets:file>`}
    </mets:fileGrp>
  </mets:fileSec>
  <mets:structMap TYPE="PHYSICAL">
    <mets:div TYPE="ITEM" DMDID="DMD_1" LABEL="${escapeXml(item.title)}"/>
  </mets:structMap>
</mets:mets>`;
}

/**
 * Renders Mustache-style patron notification templates (`{{token}}`).
 */
export function renderNoticeTemplate(
  template: string,
  variables: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_m, key: string) => {
    return variables[key] ?? '';
  });
}

/**
 * CheckIfExist Live External DOI / Title Verification (Crossref + OpenAlex fallback).
 */
export async function verifyExternalCitationByDoiOrTitle(query: {
  doi?: string;
  title: string;
}): Promise<{
  found: boolean;
  source: 'Crossref' | 'OpenAlex' | 'none';
  resolvedTitle?: string;
  resolvedDoi?: string;
  year?: number;
  detail: string;
}> {
  const cleanDoi = (query.doi ?? '').trim().replace(/^https?:\/\/doi\.org\//i, '');
  try {
    if (cleanDoi) {
      const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleanDoi)}`);
      if (res.ok) {
        const json = (await res.json()) as {
          message?: {
            title?: string[];
            DOI?: string;
            published?: { 'date-parts'?: number[][] };
          };
        };
        const msg = json.message;
        if (msg) {
          return {
            found: true,
            source: 'Crossref',
            resolvedTitle: msg.title?.[0] ?? query.title,
            resolvedDoi: msg.DOI ?? cleanDoi,
            year: msg.published?.['date-parts']?.[0]?.[0],
            detail: `DOI ${msg.DOI ?? cleanDoi} verified live via Crossref.`,
          };
        }
      }
    }
    const cleanTitle = query.title.trim();
    if (cleanTitle) {
      const res = await fetch(
        `https://api.openalex.org/works?search=${encodeURIComponent(cleanTitle)}&per-page=1`
      );
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{ title?: string; doi?: string; publication_year?: number }>;
        };
        const hit = json.results?.[0];
        if (hit) {
          return {
            found: true,
            source: 'OpenAlex',
            resolvedTitle: hit.title,
            resolvedDoi: hit.doi?.replace(/^https?:\/\/doi\.org\//i, ''),
            year: hit.publication_year,
            detail: `Title matched in OpenAlex (${hit.publication_year ?? 'n.d.'}).`,
          };
        }
      }
    }
  } catch {
    return {
      found: false,
      source: 'none',
      detail: 'External scholarly API unreachable offline; rely on deterministic local catalog check.',
    };
  }
  return {
    found: false,
    source: 'none',
    detail: 'No matching Crossref DOI or OpenAlex record found.',
  };
}
