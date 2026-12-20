import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarPlus,
  Clock,
  DoorOpen,
  Gift,
  HeartHandshake,
  MapPin,
  MessageSquare,
  QrCode,
  Repeat,
  Search,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  Book,
  BookDonation,
  ClubDiscussion,
  EventRsvp,
  EventRsvpCount,
  LibrarianAppointment,
  LibraryEvent,
  LibraryEventType,
  LibraryHoliday,
  Member,
  SpaceBooking,
  SpaceSlotAvailability,
  StudySlot,
  StudySpace,
} from '../schemas/index.ts';
import { todayISODate } from '../domain/dateUtils.ts';
import { lookupBookByIsbn } from '../services/isbnLookup.ts';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal.tsx';
import { downloadIcsEvent, parseStudySlotDates } from '../services/calendarExport.ts';
import { useI18n } from '../i18n/translations.ts';

interface CommunityPageProps {
  currentMember: Member | null;
  books: Book[];
  studySpaces: StudySpace[];
  spaceBookings: SpaceBooking[];
  spaceSlotAvailability: SpaceSlotAvailability[];
  libraryEvents: LibraryEvent[];
  eventRsvps: EventRsvp[];
  eventRsvpCounts: EventRsvpCount[];
  clubDiscussions: ClubDiscussion[];
  bookDonations: BookDonation[];
  libraryHolidays?: LibraryHoliday[];
  appointments?: LibrarianAppointment[];
  onBookAppointment?: (input: {
    librarianName: string;
    topic: string;
    appointmentDate: string;
    slotTime: string;
    notes?: string;
  }) => Promise<unknown>;
  onUpdateAppointmentStatus?: (
    id: string,
    status: LibrarianAppointment['status']
  ) => Promise<unknown>;
  onLoadAvailability: (date: string) => Promise<SpaceSlotAvailability[]>;
  onBookSpace: (input: {
    spaceId: string;
    bookingDate: string;
    slot: StudySlot;
    purpose: string;
  }) => Promise<void>;
  onBookSpaceSeries?: (input: {
    spaceId: string;
    startDate: string;
    weeks: number;
    slot: StudySlot;
    purpose: string;
  }) => Promise<void>;
  onCancelBooking: (bookingId: string) => Promise<void>;
  onCheckInSpace: (spaceCode: string, bookingId?: string) => Promise<void>;
  onReleaseStaleBookings?: () => Promise<number>;
  onCreateEvent: (input: {
    title: string;
    club_name: string;
    event_type: LibraryEventType;
    description: string;
    location: string;
    starts_at: string;
    duration_minutes: number;
    capacity: number;
    featured_book_id: string | null;
  }) => Promise<void>;
  onRsvpEvent: (eventId: string, cancel?: boolean) => Promise<void>;
  onPostDiscussion: (eventId: string, message: string) => Promise<void>;
  onSubmitDonation: (input: {
    isbn: string;
    title: string;
    authors: string;
    copy_condition: 'New' | 'Good' | 'Fair';
    condition_notes: string;
    dropoff_date: string | null;
  }) => Promise<void>;
  onSelectBook: (bookId: string) => void;
  onOpenAuth: () => void;
}

const SLOTS: Array<{ id: StudySlot; label: string; hours: string }> = [
  { id: 'Morning', label: 'Morning', hours: '08:00 – 12:00' },
  { id: 'Afternoon', label: 'Afternoon', hours: '12:00 – 17:00' },
  { id: 'Evening', label: 'Evening', hours: '17:00 – 21:00' },
];

export const CommunityPage: React.FC<CommunityPageProps> = ({
  currentMember,
  books,
  studySpaces,
  spaceBookings,
  spaceSlotAvailability,
  libraryEvents,
  eventRsvps,
  eventRsvpCounts,
  clubDiscussions,
  bookDonations,
  libraryHolidays = [],
  appointments = [],
  onBookAppointment,
  onUpdateAppointmentStatus,
  onLoadAvailability,
  onBookSpace,
  onBookSpaceSeries,
  onCancelBooking,
  onCheckInSpace,
  onReleaseStaleBookings,
  onCreateEvent,
  onRsvpEvent,
  onPostDiscussion,
  onSubmitDonation,
  onSelectBook,
  onOpenAuth,
}) => {
  const { t, l } = useI18n();
  const isStaff = currentMember?.role === 'librarian' || currentMember?.role === 'admin';
  const [subTab, setSubTab] = useState<'spaces' | 'events' | 'donate' | 'appointments'>('spaces');
  const [apptLibrarian, setApptLibrarian] = useState('Arundhati Deshmukh');
  const [apptTopic, setApptTopic] = useState('');
  const [apptDate, setApptDate] = useState(todayISODate());
  const [apptSlot, setApptSlot] = useState('11:30 AM');
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Study spaces state
  const [bookingDate, setBookingDate] = useState<string>(todayISODate());
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [availabilityRows, setAvailabilityRows] = useState<SpaceSlotAvailability[]>(spaceSlotAvailability);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>('');
  const [selectedSlot, setSelectedSlot] = useState<StudySlot>('Morning');
  const [bookingPurpose, setBookingPurpose] = useState('');
  const [repeatWeekly, setRepeatWeekly] = useState(false);
  const [recurringWeeks, setRecurringWeeks] = useState<number>(2);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Book clubs & events state
  const [eventFilter, setEventFilter] = useState<'all' | LibraryEventType>('all');
  const [expandedDiscussionId, setExpandedDiscussionId] = useState<string | null>(
    libraryEvents[0]?.id ?? null
  );
  const [discussionDraft, setDiscussionDraft] = useState('');
  const [showNewEventForm, setShowNewEventForm] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventClub, setEventClub] = useState('Nalanda Readers Circle');
  const [eventType, setEventType] = useState<LibraryEventType>('BookClub');
  const [eventLocation, setEventLocation] = useState('Floor 1 · Main Reading Hall');
  const [eventStartsAt, setEventStartsAt] = useState('');
  const [eventCapacity, setEventCapacity] = useState(25);
  const [eventBookId, setEventBookId] = useState<string>('');
  const [eventDesc, setEventDesc] = useState('');

  // Donate a book state
  const [donIsbn, setDonIsbn] = useState('');
  const [donTitle, setDonTitle] = useState('');
  const [donAuthors, setDonAuthors] = useState('');
  const [donCondition, setDonCondition] = useState<'New' | 'Good' | 'Fair'>('Good');
  const [donNotes, setDonNotes] = useState('Clean pages and intact spine.');
  const [donDate, setDonDate] = useState(todayISODate());
  const [lookingUpIsbn, setLookingUpIsbn] = useState(false);

  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const rsvpCountMap = useMemo(
    () => new Map(eventRsvpCounts.map((c) => [c.event_id, c])),
    [eventRsvpCounts]
  );

  // Keep availability synchronized when snapshot updates or date changes
  const activeAvailability = useMemo(() => {
    if (bookingDate === todayISODate() && availabilityRows === spaceSlotAvailability) {
      return spaceSlotAvailability;
    }
    return availabilityRows.length > 0 ? availabilityRows : spaceSlotAvailability;
  }, [availabilityRows, bookingDate, spaceSlotAvailability]);

  const handleDateChange = async (nextDate: string) => {
    setBookingDate(nextDate);
    try {
      const fresh = await onLoadAvailability(nextDate);
      setAvailabilityRows(fresh);
    } catch {
      // Keep optimistic view
    }
  };

  const runAction = async (fn: () => Promise<void>, okMsg: string) => {
    setBanner(null);
    try {
      await fn();
      setBanner({ kind: 'ok', text: okMsg });
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleIsbnAutofill = async () => {
    if (!donIsbn.trim()) return;
    setLookingUpIsbn(true);
    setBanner(null);
    try {
      const hit = await lookupBookByIsbn(donIsbn.trim());
      setDonTitle(hit.title);
      setDonAuthors(hit.authors.join(', '));
      if (hit.isbn_13) setDonIsbn(hit.isbn_13);
      setBanner({ kind: 'ok', text: `Auto-filled from ${hit.source}: "${hit.title}".` });
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Lookup failed.' });
    } finally {
      setLookingUpIsbn(false);
    }
  };

  const filteredEvents = useMemo(
    () =>
      libraryEvents.filter((ev) => eventFilter === 'all' || ev.event_type === eventFilter),
    [eventFilter, libraryEvents]
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
              Nalanda Community Commons
            </p>
            <h2 className="text-2xl font-bold text-slate-900">{t('navCommunity')}</h2>
            <p className="mt-1 text-sm text-slate-600">
              Reserve quiet study desks & group pods, RSVP to reading circles, or donate books to expand the shared catalog.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: 'spaces', label: 'Study Pods & Desks', icon: DoorOpen },
                { id: 'events', label: 'Book Clubs & Events', icon: Users },
                { id: 'appointments', label: '1-on-1 Appointments', icon: CalendarPlus },
                { id: 'donate', label: 'Donate a Book', icon: Gift },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  subTab === id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            banner.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* TAB 1: READING ROOMS & STUDY PODS */}
      {subTab === 'spaces' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{t('studySpacesHeading')}</h3>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  Live Occupancy: {spaceBookings.filter((b) => b.booking_date === bookingDate && (b.status === 'Confirmed' || b.status === 'CheckedIn')).length}/{Math.max(1, studySpaces.length * 3)} slots active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {l(
                  'Real-time slot locks prevent double-booking across branches and members. Unchecked-in bookings release after 15 minutes.',
                  'रीयल-टाइम स्लॉट लॉक सभी शाखाओं में दोहरी बुकिंग रोकता है।'
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onReleaseStaleBookings && (
                <button
                  type="button"
                  onClick={() =>
                    runAction(async () => {
                      const freed = await onReleaseStaleBookings();
                      const fresh = await onLoadAvailability(bookingDate);
                      setAvailabilityRows(fresh);
                      setBanner({
                        kind: 'ok',
                        text: `Released ${freed} unclaimed no-show study booking(s).`,
                      });
                    }, 'Checked for stale 15-min no-shows.')
                  }
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Release 15m No-Shows
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Building2 className="h-3.5 w-3.5 text-emerald-700" />
                <select
                  aria-label={t('branchLabel')}
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">{t('allBranches')}</option>
                  {Array.from(new Set(studySpaces.map((s) => s.branch ?? 'Main Granthalaya'))).map((br) => (
                    <option key={br} value={br}>
                      {br}
                    </option>
                  ))}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                {l('Date:', 'तिथि:')}
                <input
                  type="date"
                  min={todayISODate()}
                  value={bookingDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>
              {currentMember && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <QrCode className="h-3.5 w-3.5" /> {l('Desk / Pod QR Check-In', 'QR चेक-इन')}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {studySpaces
              .filter(
                (sp) => branchFilter === 'all' || (sp.branch ?? 'Main Granthalaya') === branchFilter
              )
              .map((space) => {
                const slotStatus = (slotId: StudySlot) => {
                  const taken = activeAvailability.find(
                    (a) => a.space_id === space.id && a.slot === slotId
                  );
                  const mine = spaceBookings.find(
                    (b) =>
                      b.space_id === space.id &&
                      b.booking_date === bookingDate &&
                      b.slot === slotId &&
                      b.member_id === currentMember?.id &&
                      (b.status === 'Confirmed' || b.status === 'CheckedIn')
                  );
                  return { taken: Boolean(taken || mine), mine };
                };

                const isSelected = selectedSpaceId === space.id;

                return (
                  <div
                    key={space.id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 shadow-sm transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                          {space.space_code}
                        </span>
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                          {space.space_type} · Cap {space.capacity}
                        </span>
                      </div>
                      <h4 className="mt-2 font-bold text-slate-900">{space.name}</h4>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3 w-3 text-emerald-600" />
                        {space.branch ?? 'Main Granthalaya'} · Floor {space.floor} · {space.wing}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {space.amenities.map((a) => (
                          <span
                            key={a}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <div className="grid grid-cols-3 gap-1.5">
                        {SLOTS.map((slot) => {
                          const { taken, mine } = slotStatus(slot.id);
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              disabled={taken && !mine}
                              onClick={() => {
                                setSelectedSpaceId(space.id);
                                setSelectedSlot(slot.id);
                              }}
                              title={slot.hours}
                              className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold transition ${
                                mine
                                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                                  : taken
                                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through'
                                    : isSelected && selectedSlot === slot.id
                                      ? 'border-slate-900 bg-slate-900 text-white'
                                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-400'
                              }`}
                            >
                              {slot.label}
                            </button>
                          );
                        })}
                      </div>

                      {isSelected && (
                        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
                          <input
                            type="text"
                            value={bookingPurpose}
                            onChange={(e) => setBookingPurpose(e.target.value)}
                            placeholder={l('Study focus / group topic (optional)', 'अध्ययन विषय (वैकल्पिक)')}
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          />
                          {onBookSpaceSeries && (
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                              <label className="inline-flex items-center gap-1.5 font-medium">
                                <input
                                  type="checkbox"
                                  checked={repeatWeekly}
                                  onChange={(e) => setRepeatWeekly(e.target.checked)}
                                  className="h-3.5 w-3.5 rounded border-slate-300"
                                />
                                <Repeat className="h-3 w-3 text-emerald-700" />
                                {t('recurringWeeklyLabel')}
                              </label>
                              {repeatWeekly && (
                                <select
                                  aria-label={t('recurringWeeksCount')}
                                  value={recurringWeeks}
                                  onChange={(e) => setRecurringWeeks(Number(e.target.value))}
                                  className="rounded border border-slate-300 px-2 py-0.5 text-[11px]"
                                >
                                  {[2, 3, 4].map((w) => (
                                    <option key={w} value={w}>
                                      {w} {t('recurringWeeksCount')}
                                    </option>
                                  ))}
                                </select>
                              )}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentMember) {
                                onOpenAuth();
                                return;
                              }
                              const doSeries = repeatWeekly && Boolean(onBookSpaceSeries);
                              runAction(
                                async () => {
                                  if (doSeries && onBookSpaceSeries) {
                                    await onBookSpaceSeries({
                                      spaceId: space.id,
                                      startDate: bookingDate,
                                      weeks: recurringWeeks,
                                      slot: selectedSlot,
                                      purpose: bookingPurpose,
                                    });
                                  } else {
                                    await onBookSpace({
                                      spaceId: space.id,
                                      bookingDate,
                                      slot: selectedSlot,
                                      purpose: bookingPurpose,
                                    });
                                  }
                                  setSelectedSpaceId('');
                                  setBookingPurpose('');
                                  setRepeatWeekly(false);
                                  const fresh = await onLoadAvailability(bookingDate);
                                  setAvailabilityRows(fresh);
                                },
                                doSeries
                                  ? `Booked weekly series for ${space.space_code} (${recurringWeeks} weeks).`
                                  : `Booked ${space.space_code} for ${bookingDate} (${selectedSlot}).`
                              );
                            }}
                            className="w-full rounded-lg bg-emerald-700 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            {currentMember
                              ? repeatWeekly
                                ? l(`Confirm ${recurringWeeks}-Week ${selectedSlot} Series`, `${recurringWeeks} सप्ताह श्रृंखला बुक करें`)
                                : l(`Confirm ${selectedSlot} Slot`, `${selectedSlot} स्लॉट कन्फर्म करें`)
                              : l('Sign In to Book Slot', 'बुकिंग हेतु लॉगिन करें')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>

          {currentMember && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                {isStaff
                  ? l('Active & Recent Desk Reservations', 'सक्रिय व हालिया कक्ष बुकिंग')
                  : l('Your Study Room Bookings', 'आपकी अध्ययन कक्ष बुकिंग')}
              </h3>
              {spaceBookings.length === 0 ? (
                <p className="mt-2 text-sm text-slate-500">
                  {l('No study space reservations yet.', 'अभी तक कोई अध्ययन कक्ष बुकिंग नहीं।')}
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {spaceBookings.slice(0, 12).map((b) => {
                    const space = studySpaces.find((s) => s.id === b.space_id);
                    return (
                      <div
                        key={b.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {space ? `${space.space_code} · ${space.name}` : b.space_id}
                            {b.series_id && (
                              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-800">
                                <Repeat className="h-2.5 w-2.5" /> Series
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            {b.booking_date} · {b.slot} Slot · {b.member_name}
                            {b.purpose ? ` — "${b.purpose}"` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              b.status === 'CheckedIn'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.status === 'Confirmed'
                                  ? 'bg-sky-100 text-sky-800'
                                  : b.status === 'Maintenance'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {b.status === 'Maintenance' ? t('maintenanceStatus') : b.status}
                          </span>
                          {(b.status === 'Confirmed' || b.status === 'CheckedIn') && (
                            <button
                              type="button"
                              title={t('downloadIcs')}
                              onClick={() => {
                                const { startDate, endDate } = parseStudySlotDates(
                                  b.booking_date,
                                  b.slot
                                );
                                downloadIcsEvent({
                                  uid: `space-${b.id}`,
                                  title: `Study Pod: ${space?.name ?? b.space_id}`,
                                  description: b.purpose || 'Reserved library study session',
                                  location: `${space?.branch ?? 'Main Granthalaya'} · ${space?.space_code ?? ''}`,
                                  startDate,
                                  endDate,
                                  filename: `study-${space?.space_code ?? b.id}.ics`,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Calendar className="h-3 w-3 text-emerald-700" /> .ics
                            </button>
                          )}
                          {b.status === 'Confirmed' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () => onCheckInSpace(space?.space_code ?? '', b.id),
                                    `Checked into ${space?.space_code ?? 'study space'}.`
                                  )
                                }
                                className="rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                              >
                                {l('Check In', 'चेक-इन')}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    () => onCancelBooking(b.id),
                                    'Study booking cancelled.'
                                  )
                                }
                                className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                {l('Cancel', 'रद्द करें')}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 2: BOOK CLUBS & LIBRARY EVENTS */}
      {subTab === 'events' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h3 className="text-base font-bold text-slate-900">{t('bookClubsHeading')}</h3>
              <p className="text-xs text-slate-500">
                Atomic seat capacity guarantees accurate waitlist & Going status.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'BookClub', 'AuthorTalk', 'Workshop'] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setEventFilter(type)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    eventFilter === type
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {type === 'all' ? 'All Events' : type}
                </button>
              ))}
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setShowNewEventForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> Host Event
                </button>
              )}
            </div>
          </div>

          {showNewEventForm && isStaff && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  async () => {
                    await onCreateEvent({
                      title: eventTitle,
                      club_name: eventClub,
                      event_type: eventType,
                      description: eventDesc,
                      location: eventLocation,
                      starts_at: eventStartsAt
                        ? new Date(eventStartsAt).toISOString()
                        : new Date(Date.now() + 7 * 86400_000).toISOString(),
                      duration_minutes: 75,
                      capacity: eventCapacity,
                      featured_book_id: eventBookId || null,
                    });
                    setShowNewEventForm(false);
                    setEventTitle('');
                    setEventDesc('');
                  },
                  'New library event published.'
                );
              }}
              className="grid gap-3 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:grid-cols-2"
            >
              <input
                required
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="Event title (e.g. Chanakya Ethics Circle)"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                value={eventClub}
                onChange={(e) => setEventClub(e.target.value)}
                placeholder="Book club name"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as LibraryEventType)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="BookClub">BookClub</option>
                <option value="AuthorTalk">AuthorTalk</option>
                <option value="Workshop">Workshop</option>
                <option value="ReadingChallenge">ReadingChallenge</option>
              </select>
              <input
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                placeholder="Room / Hall"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="datetime-local"
                value={eventStartsAt}
                onChange={(e) => setEventStartsAt(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={eventCapacity}
                  onChange={(e) => setEventCapacity(Number(e.target.value))}
                  placeholder="Capacity"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <select
                  value={eventBookId}
                  onChange={(e) => setEventBookId(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Featured book (optional)</option>
                  {books
                    .filter((b) => !b.is_archived)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                </select>
              </div>
              <textarea
                rows={2}
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                placeholder="Session agenda and chapters to read ahead…"
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
              />
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowNewEventForm(false)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Publish Event
                </button>
              </div>
            </form>
          )}

          <div className="space-y-4">
            {filteredEvents.map((ev) => {
              const counts = rsvpCountMap.get(ev.id) ?? {
                event_id: ev.id,
                going_count: 0,
                waitlist_count: 0,
              };
              const myRsvp = eventRsvps.find(
                (r) => r.event_id === ev.id && r.member_id === currentMember?.id
              );
              const featuredBook = ev.featured_book_id ? bookMap.get(ev.featured_book_id) : null;
              const discussions = clubDiscussions.filter((d) => d.event_id === ev.id);
              const isExpanded = expandedDiscussionId === ev.id;
              const isFull = counts.going_count >= ev.capacity;

              return (
                <article
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700">
                          {ev.event_type}
                        </span>
                        <span className="text-emerald-700">{ev.club_name}</span>
                      </div>
                      <h4 className="text-lg font-bold text-slate-900">{ev.title}</h4>
                      <p className="max-w-2xl text-sm text-slate-600">{ev.description}</p>
                      <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {new Date(ev.starts_at).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {ev.duration_minutes} mins
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {ev.location}
                        </span>
                      </div>
                      {featuredBook && (
                        <button
                          type="button"
                          onClick={() => onSelectBook(featuredBook.id)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <Sparkles className="h-3.5 w-3.5" /> Featured Reading: {featuredBook.title}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-right text-xs">
                        <p className="font-bold text-slate-900">
                          {counts.going_count} / {ev.capacity} Going
                        </p>
                        {counts.waitlist_count > 0 && (
                          <p className="text-amber-700">{counts.waitlist_count} waitlisted</p>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          title={t('downloadIcs')}
                          onClick={() => {
                            const startDate = new Date(ev.starts_at);
                            const endDate = new Date(
                              startDate.getTime() + (ev.duration_minutes || 75) * 60_000
                            );
                            downloadIcsEvent({
                              uid: `event-${ev.id}`,
                              title: `${ev.club_name}: ${ev.title}`,
                              description: ev.description,
                              location: ev.location,
                              startDate,
                              endDate,
                              filename: `event-${ev.id.slice(0, 8)}.ics`,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Calendar className="h-3.5 w-3.5 text-emerald-700" /> .ics
                        </button>
                        {myRsvp && myRsvp.status !== 'Cancelled' ? (
                          <>
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                              Status: {myRsvp.status}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                runAction(() => onRsvpEvent(ev.id, true), 'RSVP cancelled.')
                              }
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {l('Leave', 'छोड़ें')}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentMember) {
                                onOpenAuth();
                                return;
                              }
                              runAction(
                                () => onRsvpEvent(ev.id, false),
                                isFull ? 'Added to event waitlist!' : 'RSVP confirmed!'
                              );
                            }}
                            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            {currentMember
                              ? isFull
                                ? l('Join Waitlist', 'प्रतीक्षा सूची')
                                : l('RSVP Going', 'उपस्थिति दर्ज करें')
                              : l('Sign In to RSVP', 'लॉगिन करें')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Discussion thread */}
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => setExpandedDiscussionId(isExpanded ? null : ev.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Club Discussion ({discussions.length} messages)
                    </button>

                    {isExpanded && (
                      <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-4">
                        {discussions.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No discussion posts yet — start the conversation!
                          </p>
                        ) : (
                          discussions.map((post) => (
                            <div
                              key={post.id}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                            >
                              <div className="flex items-center justify-between text-slate-500">
                                <span className="font-semibold text-slate-800">{post.author_name}</span>
                                <span>{new Date(post.created_at).toLocaleString()}</span>
                              </div>
                              <p className="mt-1 text-slate-700">{post.message}</p>
                            </div>
                          ))
                        )}
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={discussionDraft}
                            onChange={(e) => setDiscussionDraft(e.target.value)}
                            placeholder={
                              currentMember
                                ? 'Share a reading note or question for the circle…'
                                : 'Sign in to join discussion'
                            }
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!currentMember) {
                                onOpenAuth();
                                return;
                              }
                              if (!discussionDraft.trim()) return;
                              runAction(async () => {
                                await onPostDiscussion(ev.id, discussionDraft);
                                setDiscussionDraft('');
                              }, 'Posted to club thread.');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                          >
                            <Send className="h-3 w-3" /> Post
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PATRON DONATE A BOOK */}
      {subTab === 'donate' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!currentMember) {
                onOpenAuth();
                return;
              }
              runAction(async () => {
                await onSubmitDonation({
                  isbn: donIsbn,
                  title: donTitle,
                  authors: donAuthors,
                  copy_condition: donCondition,
                  condition_notes: donNotes,
                  dropoff_date: donDate || null,
                });
                setDonIsbn('');
                setDonTitle('');
                setDonAuthors('');
              }, 'Book donation pledge submitted! Librarians will review it shortly.');
            }}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6"
          >
            <div className="flex items-center gap-2">
              <HeartHandshake className="h-5 w-5 text-emerald-700" />
              <h3 className="text-lg font-bold text-slate-900">{t('donationsHeading')}</h3>
            </div>
            <p className="text-xs text-slate-600">
              Pledge clean physical books to Nalanda Granthalaya. Enter an ISBN to auto-fill metadata from Open Library / Google Books.
            </p>

            <div>
              <label className="text-xs font-semibold text-slate-700">ISBN-13 / ISBN-10 (optional)</label>
              <div className="mt-1 flex gap-2">
                <input
                  value={donIsbn}
                  onChange={(e) => setDonIsbn(e.target.value)}
                  placeholder="9780143440055"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm"
                />
                <button
                  type="button"
                  disabled={lookingUpIsbn || !donIsbn.trim()}
                  onClick={handleIsbnAutofill}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  <Search className="h-3.5 w-3.5" />
                  {lookingUpIsbn ? 'Fetching…' : 'Auto-Fill'}
                </button>
              </div>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Book Title *
              <input
                required
                value={donTitle}
                onChange={(e) => setDonTitle(e.target.value)}
                placeholder="e.g. Early Indians"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Author(s)
              <input
                value={donAuthors}
                onChange={(e) => setDonAuthors(e.target.value)}
                placeholder="e.g. Tony Joseph"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">
                Physical Condition
                <select
                  value={donCondition}
                  onChange={(e) => setDonCondition(e.target.value as 'New' | 'Good' | 'Fair')}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="New">New / Crisp</option>
                  <option value="Good">Good (Clean Pages)</option>
                  <option value="Fair">Fair (Light Wear)</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Preferred Drop-off Date
                <input
                  type="date"
                  min={todayISODate()}
                  value={donDate}
                  onChange={(e) => setDonDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="block text-xs font-semibold text-slate-700">
              Condition Notes
              <textarea
                rows={2}
                value={donNotes}
                onChange={(e) => setDonNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-sm"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-lg bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              {currentMember ? 'Submit Book Donation' : 'Sign In to Donate a Book'}
            </button>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-6">
            <h3 className="text-base font-bold text-slate-900">
              {isStaff ? 'All Community Donation Pledges' : 'Your Donation Pledges'}
            </h3>
            {!currentMember ? (
              <p className="mt-3 text-sm text-slate-500">
                Sign in to track your donated books from submission through cataloging.
              </p>
            ) : bookDonations.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No book donations recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {bookDonations.map((d) => (
                  <div key={d.id} className="space-y-1 py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">{d.title}</p>
                        <p className="text-xs text-slate-500">
                          {d.authors || 'Unknown Author'} · Condition: {d.copy_condition} · Donor: {d.donor_name}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          d.status === 'AddedToCatalog'
                            ? 'bg-emerald-100 text-emerald-800'
                            : d.status === 'Accepted'
                              ? 'bg-sky-100 text-sky-800'
                              : d.status === 'Declined'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {d.status}
                      </span>
                    </div>
                    {d.staff_notes && (
                      <p className="text-xs text-slate-600">Desk Note: {d.staff_notes}</p>
                    )}
                    {d.cataloged_book_id && (
                      <button
                        type="button"
                        onClick={() => onSelectBook(d.cataloged_book_id!)}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        View in Catalog →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'appointments' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4 lg:col-span-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <CalendarPlus className="h-4 w-4 text-emerald-700" />
              Book 1-on-1 Librarian / Tech-Help Consultation
            </h3>
            <p className="text-xs text-slate-600">
              Schedule 30-minute research assistance, thesis formatting, or accessibility hardware onboarding sessions.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!currentMember) {
                  onOpenAuth();
                  return;
                }
                if (!onBookAppointment || !apptTopic.trim()) return;
                void runAction(async () => {
                  await onBookAppointment({
                    librarianName: apptLibrarian,
                    topic: apptTopic.trim(),
                    appointmentDate: apptDate,
                    slotTime: apptSlot,
                  });
                  setApptTopic('');
                }, 'Booked 1-on-1 librarian consultation!');
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  aria-label="Librarian specialist"
                  value={apptLibrarian}
                  onChange={(e) => setApptLibrarian(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="Arundhati Deshmukh">Arundhati Deshmukh (Archives &amp; Theses)</option>
                  <option value="Raghavendra Kulkarni">Raghavendra Kulkarni (CS &amp; Data Science)</option>
                  <option value="Reference Desk Staff">General Reference &amp; Tech Help</option>
                </select>
                <input
                  type="date"
                  value={apptDate}
                  onChange={(e) => setApptDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  aria-label="Appointment time slot"
                  value={apptSlot}
                  onChange={(e) => setApptSlot(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="10:00 AM">10:00 AM</option>
                  <option value="11:30 AM">11:30 AM</option>
                  <option value="02:30 PM">02:30 PM</option>
                  <option value="04:30 PM">04:30 PM</option>
                </select>
                <input
                  required
                  value={apptTopic}
                  onChange={(e) => setApptTopic(e.target.value)}
                  placeholder="Consultation topic (e.g., Zotero citations)"
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-emerald-800 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                {currentMember ? 'Confirm 1-on-1 Appointment' : 'Sign In to Book Appointment'}
              </button>
            </form>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                My Consultations ({appointments.length})
              </h4>
              {appointments.length === 0 ? (
                <p className="text-xs text-slate-500">No upcoming consultations booked yet.</p>
              ) : (
                appointments.map((ap) => (
                  <div key={ap.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">{ap.topic}</p>
                      <p className="text-[11px] text-slate-600">
                        {ap.appointment_date} · {ap.slot_time} · With {ap.librarian_name}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-900">
                        {ap.status}
                      </span>
                      {ap.status === 'Scheduled' && onUpdateAppointmentStatus && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(
                              async () => {
                                await onUpdateAppointmentStatus(ap.id, 'Cancelled');
                              },
                              'Appointment cancelled.'
                            )
                          }
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] text-rose-700 hover:bg-rose-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-3 lg:col-span-6">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Calendar className="h-4 w-4 text-amber-700" />
              Service-Point Holiday &amp; Closure Calendar ({libraryHolidays.length})
            </h3>
            <p className="text-xs text-slate-600">
              Loan due dates landing on closed holidays roll forward automatically, and late fines never accrue on closed days.
            </p>
            {libraryHolidays.length === 0 ? (
              <p className="text-xs text-slate-500">All branches operating on regular open schedule.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {libraryHolidays.map((h) => (
                  <div key={h.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div>
                      <p className="font-semibold text-slate-900">{h.title}</p>
                      <p className="text-[11px] text-slate-600">
                        Branch: {h.branch} {h.is_recurring_yearly ? '· Annual Recurring' : ''}
                      </p>
                    </div>
                    <span className="rounded-lg bg-amber-100 px-2.5 py-1 font-mono font-bold text-amber-950">
                      {h.holiday_date}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <BarcodeScannerModal
        isOpen={scannerOpen}
        title="Scan Study Pod / Carrel QR"
        hint="Scan the QR label on the study room door (e.g., POD-2A, DESK-1A) to check in instantly."
        onClose={() => setScannerOpen(false)}
        onScan={(code) => {
          setScannerOpen(false);
          runAction(() => onCheckInSpace(code), `Checked in at study space ${code}.`);
        }}
      />
    </div>
  );
};
