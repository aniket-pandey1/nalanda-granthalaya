import React, { useMemo, useState } from 'react';
import { Compass, Layers, MapPin, X } from 'lucide-react';
import type { Copy } from '../schemas/index.ts';
import { StatusBadge, copyStatusTone } from './StatusBadge.tsx';

interface ShelfMapModalProps {
  bookTitle: string;
  copies: Copy[];
  initialLocation?: string;
  onClose: () => void;
}

interface ParsedLocation {
  floorKey: '1' | '2' | '3' | 'digital';
  wingLabel: string;
  bayCode: string;
  raw: string;
}

export function parseShelfLocation(location: string): ParsedLocation {
  const clean = location.trim();
  const lower = clean.toLowerCase();
  const parts = clean.split('·').map((s) => s.trim());
  const bayCode = parts[parts.length - 1] ?? 'A1';
  const wingLabel = parts[1] ?? parts[0] ?? 'General Stacks';

  if (lower.includes('digital')) {
    return { floorKey: 'digital', wingLabel: 'Digital Collection', bayCode, raw: clean };
  }
  if (lower.includes('floor 2')) {
    return { floorKey: '2', wingLabel, bayCode, raw: clean };
  }
  if (lower.includes('floor 3')) {
    return { floorKey: '3', wingLabel, bayCode, raw: clean };
  }
  return { floorKey: '1', wingLabel, bayCode, raw: clean };
}

const FLOOR_ZONES: Record<
  '1' | '2' | '3' | 'digital',
  {
    name: string;
    subtitle: string;
    wings: Array<{ id: string; label: string; keywords: string[]; x: number; y: number; w: number; h: number }>;
  }
> = {
  '1': {
    name: 'Floor 1 · Heritage & Literature Commons',
    subtitle: 'Circulation Desk, Fiction, Biography, Poetry & Quiet Reading Carrels (DESK-1A / 1B)',
    wings: [
      { id: 'bio', label: 'Biography Wing (C4)', keywords: ['biography'], x: 24, y: 24, w: 170, h: 95 },
      { id: 'hindi', label: 'Hindi Literature (A8)', keywords: ['hindi'], x: 214, y: 24, w: 170, h: 95 },
      { id: 'indian', label: 'Indian Literature (D2)', keywords: ['indian literature', 'fiction'], x: 404, y: 24, w: 170, h: 95 },
      { id: 'poetry', label: 'Poetry Collection (C6)', keywords: ['poetry'], x: 24, y: 145, w: 260, h: 85 },
      { id: 'circ', label: 'Circulation & Help Desk + DESK-1A/1B', keywords: ['general', 'desk', 'hall'], x: 304, y: 145, w: 270, h: 85 },
    ],
  },
  '2': {
    name: 'Floor 2 · STEM, Systems & Reference',
    subtitle: 'Computer Science Stacks, Collaborative Study Pods (POD-2A / 2B) & Media Carrel 2C',
    wings: [
      { id: 'tech-a', label: 'Technology Wing · A3', keywords: ['technology', 'a3'], x: 24, y: 24, w: 180, h: 95 },
      { id: 'tech-b', label: 'Technology Wing · B1', keywords: ['b1', 'systems', 'science'], x: 224, y: 24, w: 170, h: 95 },
      { id: 'ref', label: 'Reference Desk · R1', keywords: ['reference'], x: 414, y: 24, w: 160, h: 95 },
      { id: 'pods', label: 'POD-2A / POD-2B & CARREL-2C', keywords: ['pod', 'carrel'], x: 24, y: 145, w: 550, h: 85 },
    ],
  },
  '3': {
    name: 'Floor 3 · History, Ethics & Research Sanctuary',
    subtitle: 'Quiet Philosophy Alcove, Ancient Governance & Research Desk (DESK-3A)',
    wings: [
      { id: 'ethics', label: 'Ethics Wing · W3', keywords: ['ethics'], x: 24, y: 24, w: 170, h: 100 },
      { id: 'hist', label: 'History Wing · H2', keywords: ['history'], x: 214, y: 24, w: 170, h: 100 },
      { id: 'phil', label: 'Philosophy Wing · P1', keywords: ['philosophy'], x: 404, y: 24, w: 170, h: 100 },
      { id: 'quiet3', label: 'Chanakya Silent Research Zone (DESK-3A)', keywords: ['research', 'chanakya'], x: 24, y: 145, w: 550, h: 85 },
    ],
  },
  digital: {
    name: 'Digital Vault · Instant Cloud Reader',
    subtitle: 'No physical stack visit required — open directly in the In-App Reader',
    wings: [
      { id: 'ebook', label: 'Open-Access Ebook Collection · Ebook-12', keywords: ['ebook'], x: 24, y: 40, w: 260, h: 150 },
      { id: 'audio', label: 'Digital Audio Archive · Audio-04', keywords: ['audio'], x: 314, y: 40, w: 260, h: 150 },
    ],
  },
};

export const ShelfMapModal: React.FC<ShelfMapModalProps> = ({
  bookTitle,
  copies,
  initialLocation,
  onClose,
}) => {
  const defaultLoc = initialLocation ?? copies[0]?.shelf_location ?? 'Floor 1 · General · A1';
  const parsedInitial = useMemo(() => parseShelfLocation(defaultLoc), [defaultLoc]);
  const [activeFloor, setActiveFloor] = useState<'1' | '2' | '3' | 'digital'>(parsedInitial.floorKey);
  const [selectedLoc, setSelectedLoc] = useState<string>(defaultLoc);

  const activeParsed = useMemo(() => parseShelfLocation(selectedLoc), [selectedLoc]);
  const floorInfo = FLOOR_ZONES[activeFloor];

  const isZoneHighlighted = (zone: (typeof floorInfo.wings)[number]) => {
    if (activeFloor !== activeParsed.floorKey) return false;
    const targetLower = `${activeParsed.wingLabel} ${activeParsed.bayCode}`.toLowerCase();
    return zone.keywords.some((kw) => targetLower.includes(kw));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive library shelf locator"
    >
      <div className="animate-modal-in max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700">
              <Compass className="h-4 w-4" /> Interactive Floor & Wing Shelf Map
            </div>
            <h2 className="mt-0.5 text-lg font-bold text-slate-900">{bookTitle}</h2>
            <p className="text-xs text-slate-500">
              Pinned location: <span className="font-semibold text-slate-800">{selectedLoc}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close shelf map"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {/* Floor switcher tabs */}
          <div className="flex flex-wrap gap-2">
            {(['1', '2', '3', 'digital'] as const).map((floorKey) => (
              <button
                key={floorKey}
                type="button"
                onClick={() => setActiveFloor(floorKey)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeFloor === floorKey
                    ? 'bg-slate-900 text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                {floorKey === 'digital' ? 'Digital Vault' : `Floor ${floorKey}`}
                {parsedInitial.floorKey === floorKey && (
                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] text-emerald-200">
                    Book Here
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Architectural SVG Floorplan */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-2">
              <h3 className="text-sm font-bold text-slate-900">{floorInfo.name}</h3>
              <p className="text-xs text-slate-500">{floorInfo.subtitle}</p>
            </div>
            <svg
              viewBox="0 0 600 250"
              className="w-full rounded-lg border border-slate-200 bg-white"
              role="img"
              aria-label={`Floorplan for ${floorInfo.name}`}
            >
              <rect x="6" y="6" width="588" height="238" rx="10" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
              {/* Main hallway */}
              <line x1="20" y1="132" x2="580" y2="132" stroke="#cbd5e1" strokeDasharray="5 5" strokeWidth="1.5" />
              {floorInfo.wings.map((zone) => {
                const active = isZoneHighlighted(zone);
                return (
                  <g key={zone.id}>
                    <rect
                      x={zone.x}
                      y={zone.y}
                      width={zone.w}
                      height={zone.h}
                      rx="8"
                      fill={active ? '#ecfdf5' : '#ffffff'}
                      stroke={active ? '#059669' : '#cbd5e1'}
                      strokeWidth={active ? 2.5 : 1.2}
                    />
                    <text
                      x={zone.x + zone.w / 2}
                      y={zone.y + zone.h / 2 - (active ? 6 : 0)}
                      textAnchor="middle"
                      fontSize="11.5"
                      fontWeight={active ? '700' : '500'}
                      fill={active ? '#065f46' : '#475569'}
                    >
                      {zone.label}
                    </text>
                    {active && (
                      <g transform={`translate(${zone.x + zone.w / 2}, ${zone.y + zone.h / 2 + 14})`}>
                        <rect x="-46" y="-10" width="92" height="20" rx="10" fill="#059669" />
                        <text x="0" y="3.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffffff">
                          Bay {activeParsed.bayCode}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Clickable Copy Locations */}
          {copies.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Select a Copy to Pin on Map
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {copies.map((copy) => (
                  <button
                    key={copy.id}
                    type="button"
                    onClick={() => {
                      setSelectedLoc(copy.shelf_location);
                      setActiveFloor(parseShelfLocation(copy.shelf_location).floorKey);
                    }}
                    className={`flex items-center justify-between rounded-lg border p-2.5 text-left text-xs transition ${
                      selectedLoc === copy.shelf_location
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="font-mono font-semibold text-slate-800">{copy.copy_code}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-slate-600">
                        <MapPin className="h-3 w-3 text-emerald-600" />
                        {copy.shelf_location}
                      </p>
                    </div>
                    <StatusBadge tone={copyStatusTone(copy.status)}>{copy.status}</StatusBadge>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
