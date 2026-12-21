import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CopyCheck,
  Database,
  Layers,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import type {
  Book,
  CirculationEmailReceipt,
  CollectionConspectusEntry,
  ConservationTreatment,
  Copy,
  EventRsvp,
  LibrarySettings,
  Loan,
  Member,
  RiskRegisterEntry,
} from '../schemas/index.ts';
import {
  calculateInstitutionalSroi,
  cloneCirculationPolicyConfig,
  computeDifferentiallyPrivateCount,
  evaluateAshraeVaultRiskAlert,
  evaluateConspectusStrengthLabel,
} from '../domain/index.ts';

interface Phase12GovernanceLabProps {
  books: Book[];
  copies: Copy[];
  members: Member[];
  loans: Loan[];
  eventRsvps: EventRsvp[];
  treatments: ConservationTreatment[];
  settings: LibrarySettings;
  conspectus: CollectionConspectusEntry[];
  riskEntries: RiskRegisterEntry[];
  emailReceipts: CirculationEmailReceipt[];
  onSaveConspectus: (input: Omit<CollectionConspectusEntry, 'id' | 'updated_at'>) => Promise<void>;
  onSaveRiskEntry: (input: Omit<RiskRegisterEntry, 'id' | 'updated_at'>) => Promise<void>;
  onResolveRisk: (id: string, status: RiskRegisterEntry['status']) => Promise<void>;
  onConsumeDpBudget: (epsilon: number) => Promise<void>;
  onSendEmailReceipt: (input: {
    memberId: string;
    actionType: CirculationEmailReceipt['action_type'];
    bookTitle: string;
    dueDate: string | null;
  }) => Promise<void>;
  onUpdateSettings: (patch: Partial<LibrarySettings>) => Promise<void>;
}

export const Phase12GovernanceLab: React.FC<Phase12GovernanceLabProps> = ({
  books,
  copies,
  members,
  loans,
  eventRsvps,
  treatments,
  settings,
  conspectus,
  riskEntries,
  emailReceipts,
  onSaveConspectus,
  onSaveRiskEntry,
  onResolveRisk,
  onConsumeDpBudget,
  onSendEmailReceipt,
  onUpdateSettings,
}) => {
  const [division, setDivision] = useState('Machine Learning & Information Retrieval');
  const [callRange, setCallRange] = useState('006.3–006.7');
  const [strength, setStrength] = useState(3);
  const [desired, setDesired] = useState(5);
  const [acqUnit, setAcqUnit] = useState('stem');

  const [riskAsset, setRiskAsset] = useState('Basement Periodicals Annex');
  const [riskHazard, setRiskHazard] = useState<RiskRegisterEntry['hazard_type']>('Flood');
  const [riskPlaybook, setRiskPlaybook] = useState('Elevate boxes 15cm, deploy dehumidifiers, bag soaked volumes.');

  const [epsilonStep, setEpsilonStep] = useState(0.5);
  const [dpPreview, setDpPreview] = useState<number | null>(null);
  const [targetCloneBranch, setTargetCloneBranch] = useState('South Science Annex');

  const [receiptMemberId, setReceiptMemberId] = useState(members[0]?.id ?? '');
  const [receiptBookTitle, setReceiptBookTitle] = useState(books[0]?.title ?? 'Catalog Title');
  const [receiptAction, setReceiptAction] = useState<CirculationEmailReceipt['action_type']>('Checkout');
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const sroi = useMemo(
    () => calculateInstitutionalSroi(loans.length, eventRsvps.length),
    [loans.length, eventRsvps.length]
  );

  const ashraeRisk = useMemo(
    () => evaluateAshraeVaultRiskAlert(treatments, books, copies),
    [treatments, books, copies]
  );

  const totalEps = settings.dp_epsilon_budget_total ?? 10;
  const usedEps = settings.dp_epsilon_consumed ?? 0;

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-emerald-200 bg-white p-5 shadow-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-serif-display text-lg font-bold text-stone-900">
              Conspectus Strategy · IFLA Risk Register · ε-DP Privacy · Policy Clone · SROI
            </h2>
            <p className="text-xs text-stone-600">
              RLG/OCLC Conspectus 1–5 Matrix · Acquisitions Unit Scoping · Collections Safeguarding Plan (CSP) · OpenDP Budget · Evergreen 3.17 Policy Cloner &amp; Email Receipts
            </p>
          </div>
          {toast && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
            <p className="text-stone-600">Institutional SROI Ratio</p>
            <p className="text-lg font-bold text-emerald-900">{sroi.sroiRatio}x ROI</p>
            <p className="text-[10px] text-emerald-800">{sroi.netReturnHeadline}</p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
            <p className="text-stone-600">ε-Differential Privacy Budget</p>
            <p className="text-lg font-bold text-sky-900">
              ε {usedEps} / {totalEps}
            </p>
            <p className="text-[10px] text-sky-800">
              {dpPreview !== null ? `Latest Noisy Loans Count: ${dpPreview}` : 'OpenDP Laplace Guard Active'}
            </p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
            <p className="text-stone-600">ASHRAE / Risk Register Tier</p>
            <p className="text-lg font-bold text-amber-950">{ashraeRisk.recommendedPriorityTier}</p>
            <p className="text-[10px] text-amber-900">
              {ashraeRisk.fragileTitlesCount} fragile / restricted item(s)
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <p className="text-stone-600">Cloned Branch Policies</p>
            <p className="text-lg font-bold text-stone-900">{(settings.cloned_policies ?? []).length}</p>
            <p className="text-[10px] text-stone-600">Acq Units: main, stem, law, archives</p>
          </div>
        </div>
      </div>

      {/* Row 1: RLG/OCLC Conspectus Matrix + IFLA Risk Register */}
      <div className="grid gap-4 lg:grid-cols-2 text-xs">
        <section className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3">
          <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
            <Layers className="h-4 w-4 text-emerald-700" /> RLG / OCLC Conspectus Matrix ({conspectus.length})
          </span>
          <div className="space-y-1.5">
            {conspectus.slice(0, 4).map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                <div>
                  <p className="font-semibold text-stone-900">
                    {c.subject_division} ({c.call_range})
                  </p>
                  <p className="text-[10px] text-stone-600">
                    Existing: {evaluateConspectusStrengthLabel(c.existing_strength)} → Desired: {evaluateConspectusStrengthLabel(c.desired_level)} · Unit: <span className="font-mono">{c.acq_unit}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-3">
            <input
              value={division}
              onChange={(e) => setDivision(e.target.value)}
              placeholder="Subject division"
              className="rounded border border-stone-300 px-2 py-1 text-[11px]"
            />
            <input
              value={callRange}
              onChange={(e) => setCallRange(e.target.value)}
              placeholder="Call range"
              className="rounded border border-stone-300 px-2 py-1 text-[11px]"
            />
            <select
              aria-label="Acquisitions Unit scope"
              value={acqUnit}
              onChange={(e) => setAcqUnit(e.target.value)}
              className="rounded border border-stone-300 px-2 py-1 text-[11px]"
            >
              <option value="main">Unit: main</option>
              <option value="stem">Unit: stem</option>
              <option value="law">Unit: law</option>
              <option value="archives">Unit: archives</option>
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px]">
              Existing (1-5):
              <input
                type="number"
                min={1}
                max={5}
                value={strength}
                onChange={(e) => setStrength(Number(e.target.value))}
                className="ml-1 w-12 rounded border border-stone-300 px-1 py-0.5"
              />
            </label>
            <label className="text-[11px]">
              Goal (1-5):
              <input
                type="number"
                min={1}
                max={5}
                value={desired}
                onChange={(e) => setDesired(Number(e.target.value))}
                className="ml-1 w-12 rounded border border-stone-300 px-1 py-0.5"
              />
            </label>
            <button
              type="button"
              onClick={async () => {
                await onSaveConspectus({
                  subject_division: division.trim(),
                  call_range: callRange.trim(),
                  existing_strength: strength,
                  current_intensity: strength,
                  desired_level: desired,
                  acq_unit: acqUnit,
                });
                notify('Saved Conspectus division target & Acquisitions Unit scope.');
              }}
              className="ml-auto rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
            >
              Add Conspectus Entry
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-rose-200 bg-rose-50/30 p-4 space-y-3">
          <span className="inline-flex items-center gap-1.5 font-bold text-rose-950">
            <ShieldAlert className="h-4 w-4 text-rose-700" /> IFLA Risk Register &amp; Salvage Playbook ({riskEntries.length})
          </span>
          <div className="space-y-1.5">
            {riskEntries.slice(0, 3).map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-white p-2.5">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-stone-900">
                    {r.asset_or_zone} ({r.hazard_type} · {r.priority_tier})
                  </p>
                  <p className="text-[10px] text-stone-600">{r.salvage_playbook}</p>
                </div>
                {r.status !== 'Mitigated' ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onResolveRisk(r.id, 'Mitigated');
                      notify('Marked collection risk mitigated.');
                    }}
                    className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-900"
                  >
                    Mitigate
                  </button>
                ) : (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-900">
                    Mitigated
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <input
              value={riskAsset}
              onChange={(e) => setRiskAsset(e.target.value)}
              placeholder="Collection asset or vault zone"
              className="rounded border border-rose-200 bg-white px-2 py-1 text-[11px]"
            />
            <select
              aria-label="Hazard type"
              value={riskHazard}
              onChange={(e) => setRiskHazard(e.target.value as RiskRegisterEntry['hazard_type'])}
              className="rounded border border-rose-200 bg-white px-2 py-1 text-[11px]"
            >
              <option value="Flood">Flood / Water</option>
              <option value="Mold">Mold / Humidity Spike</option>
              <option value="Fire">Fire / Smoke</option>
              <option value="Cyber">Cyber / Ransomware</option>
              <option value="Pests">Pests</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              value={riskPlaybook}
              onChange={(e) => setRiskPlaybook(e.target.value)}
              placeholder="Immediate emergency salvage steps"
              className="flex-1 rounded border border-rose-200 bg-white px-2 py-1 text-[11px]"
            />
            <button
              type="button"
              onClick={async () => {
                await onSaveRiskEntry({
                  asset_or_zone: riskAsset.trim(),
                  hazard_type: riskHazard,
                  priority_tier: 'Tier1_Immediate',
                  salvage_playbook: riskPlaybook.trim(),
                  ashrae_threshold_note: 'Target 18–21 °C / 35–50% RH',
                  status: 'Active',
                });
                notify('Added IFLA Risk Register & Salvage Plan item.');
              }}
              className="rounded-lg bg-rose-900 px-3 py-1 font-semibold text-white hover:bg-rose-800"
            >
              Log Risk
            </button>
          </div>
        </section>
      </div>

      {/* Row 2: Differential Privacy Budget, Policy Cloner, Email Receipt Dispatcher */}
      <div className="grid gap-4 lg:grid-cols-3 text-xs">
        <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-sky-950">
            <Database className="h-4 w-4 text-sky-700" /> Differential Privacy Query Budget
          </span>
          <p className="text-[11px] text-stone-600">
            Remaining ε: {(totalEps - usedEps).toFixed(2)} of {totalEps}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step={0.1}
              min={0.1}
              max={2}
              value={epsilonStep}
              onChange={(e) => setEpsilonStep(Number(e.target.value))}
              className="w-20 rounded border border-sky-300 bg-white px-2 py-1 text-[11px]"
            />
            <button
              type="button"
              onClick={async () => {
                const dp = computeDifferentiallyPrivateCount(loans.length, epsilonStep, loans.length + 3);
                await onConsumeDpBudget(epsilonStep);
                setDpPreview(dp.noisyCount);
                notify(`Consumed ε=${dp.epsilonSpent} -> DP noisy count: ${dp.noisyCount}`);
              }}
              className="rounded-lg bg-sky-900 px-3 py-1 font-semibold text-white hover:bg-sky-800"
            >
              Run DP Query
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-indigo-950">
            <CopyCheck className="h-4 w-4 text-indigo-700" /> Evergreen 3.17 Policy Cloner
          </span>
          <div className="flex gap-1.5">
            <input
              value={targetCloneBranch}
              onChange={(e) => setTargetCloneBranch(e.target.value)}
              placeholder="Target branch name"
              className="flex-1 rounded border border-indigo-300 bg-white px-2 py-1 text-[11px]"
            />
            <button
              type="button"
              onClick={async () => {
                const cloned = cloneCirculationPolicyConfig(
                  'Main Granthalaya',
                  targetCloneBranch,
                  settings.max_active_loans,
                  settings.loan_period_days
                );
                await onUpdateSettings({
                  cloned_policies: [...(settings.cloned_policies ?? []), cloned],
                });
                notify(`Cloned policy profile for ${targetCloneBranch}.`);
              }}
              className="rounded-lg bg-indigo-900 px-3 py-1 font-semibold text-white hover:bg-indigo-800"
            >
              Clone Policy
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4 space-y-2">
          <span className="inline-flex items-center gap-1.5 font-bold text-stone-900">
            <Mail className="h-4 w-4 text-emerald-700" /> Circulation Email Receipt ({emailReceipts.length})
          </span>
          <div className="grid gap-1.5 sm:grid-cols-2">
            <select
              aria-label="Receipt recipient member"
              value={receiptMemberId}
              onChange={(e) => setReceiptMemberId(e.target.value)}
              className="rounded border border-stone-300 px-2 py-1 text-[11px]"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name}
                </option>
              ))}
            </select>
            <select
              aria-label="Receipt action type"
              value={receiptAction}
              onChange={(e) =>
                setReceiptAction(e.target.value as CirculationEmailReceipt['action_type'])
              }
              className="rounded border border-stone-300 px-2 py-1 text-[11px]"
            >
              <option value="Checkout">Checkout Receipt</option>
              <option value="Renew">Renew Receipt</option>
              <option value="CheckIn">Check-In Receipt</option>
            </select>
          </div>
          <div className="flex gap-1.5">
            <input
              value={receiptBookTitle}
              onChange={(e) => setReceiptBookTitle(e.target.value)}
              className="flex-1 rounded border border-stone-300 px-2 py-1 text-[11px]"
            />
            <button
              type="button"
              onClick={async () => {
                await onSendEmailReceipt({
                  memberId: receiptMemberId || members[0]!.id,
                  actionType: receiptAction,
                  bookTitle: receiptBookTitle.trim() || 'Catalog Item',
                  dueDate:
                    receiptAction === 'CheckIn'
                      ? null
                      : new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
                });
                notify(`Dispatched ${receiptAction} email receipt.`);
              }}
              className="rounded-lg bg-emerald-900 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
            >
              Send Receipt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
