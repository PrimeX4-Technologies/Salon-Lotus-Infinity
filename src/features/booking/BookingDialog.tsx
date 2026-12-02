import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  LoaderCircle,
  Phone,
  Scissors,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";

import { apiErrorMessage } from "../../api/client";
import { customerApi } from "../../api/customer";
import { publicApi } from "../../api/public";
import type {
  AdvancePolicy,
  AvailabilitySlot,
  Booking,
  PricePresentation,
  Service,
} from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
} from "../../components/AsyncState";
import { pickDefaultBranch } from "../../lib/branch";
import {
  formatDuration,
  formatMoney,
  formatPrice,
  formatTime,
  futureDate,
  localDateInput,
} from "../../lib/format";

interface SelectedSlot {
  employee: { id: string; name: string; title?: string; avatarUrl?: string };
  slot: AvailabilitySlot;
}

const STEP_TEXT: Record<number, { title: string; subtitle: string }> = {
  1: {
    title: "Choose Your Service",
    subtitle: "Select from our premium offerings",
  },
  2: { title: "Pick a Date", subtitle: "When would you like to visit?" },
  3: { title: "Select a Time", subtitle: "Choose your preferred slot" },
  4: { title: "Your Details", subtitle: "Tell us about yourself" },
  5: { title: "Review & Confirm", subtitle: "Finalize your appointment" },
};

const estimateMinor = (price?: PricePresentation): number | undefined => {
  if (!price) return undefined;
  if (price.mode === "fixed") return price.amountMinor;
  if (price.mode === "starting_from" || price.mode === "range")
    return price.fromAmountMinor;
  return undefined;
};

const advanceMinor = (
  policy: AdvancePolicy | null | undefined,
  estimate?: number,
): number => {
  if (!policy || policy.requirement !== "required") return 0;
  if (policy.calculation === "fixed") return policy.fixedAmountMinor ?? 0;
  if (policy.calculation === "percentage" && estimate !== undefined)
    return Math.round((estimate * (policy.percentage ?? 0)) / 100);
  return 0;
};

const formatLongDate = (iso: string, timeZone = "Asia/Colombo") =>
  new Intl.DateTimeFormat("en-LK", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone,
  }).format(new Date(iso));

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (value: number) => String(value).padStart(2, "0");

function Stepper({ step }: { step: number }) {
  return (
    <ol
      className="mt-5 flex items-center justify-center"
      aria-label="Booking progress"
    >
      {[1, 2, 3, 4, 5].map((n, index) => (
        <li key={n} className="flex items-center">
          {index > 0 && (
            <span
              className={`h-px w-6 sm:w-8 ${n <= step ? "bg-[#d4af37]" : "bg-zinc-700"}`}
            />
          )}
          <span
            aria-current={n === step ? "step" : undefined}
            className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold ${
              n < step
                ? "bg-[#b8962a] text-black"
                : n === step
                  ? "bg-[#d4af37] text-black ring-4 ring-[#d4af37]/20"
                  : "border border-zinc-700 bg-zinc-800 text-zinc-500"
            }`}
          >
            {n < step ? <Check className="h-4 w-4" /> : n}
          </span>
        </li>
      ))}
    </ol>
  );
}

function CalendarPicker({
  value,
  min,
  max,
  available,
  checking,
  onChange,
}: {
  value: string;
  min: string;
  max: string;
  available: Set<string> | null;
  checking: boolean;
  onChange: (date: string) => void;
}) {
  const start = value || min;
  const [view, setView] = useState(() => ({
    year: Number(start.slice(0, 4)),
    month: Number(start.slice(5, 7)) - 1,
  }));
  const monthIndex = (year: number, month: number) => year * 12 + month;
  const current = monthIndex(view.year, view.month);
  const minIndex = monthIndex(
    Number(min.slice(0, 4)),
    Number(min.slice(5, 7)) - 1,
  );
  const maxIndex = monthIndex(
    Number(max.slice(0, 4)),
    Number(max.slice(5, 7)) - 1,
  );
  const firstWeekday = new Date(view.year, view.month, 1).getDay();
  const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
  const label = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(view.year, view.month, 1));
  const shift = (delta: number) =>
    setView(({ year, month }) => {
      const target = monthIndex(year, month) + delta;
      return { year: Math.floor(target / 12), month: target % 12 };
    });
  const selectedLabel = value
    ? new Intl.DateTimeFormat("en-LK", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(`${value}T00:00:00`))
    : null;
  const cells: Array<number | null> = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div>
      <div className="mb-5 flex items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
        <CalendarDays className="h-5 w-5 shrink-0 text-[#d4af37]" />
        <span
          className={`text-sm ${selectedLabel ? "font-medium text-white" : "text-zinc-500"}`}
        >
          {selectedLabel ?? "Select a date"}
        </span>
      </div>
      <div className="mb-5 flex items-center justify-between">
        <button
          onClick={() => shift(-1)}
          disabled={current <= minIndex}
          className="rounded-full p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="font-serif text-lg font-semibold text-white">{label}</p>
        <button
          onClick={() => shift(1)}
          disabled={current >= maxIndex}
          className="rounded-full p-2 text-zinc-300 hover:bg-zinc-800 disabled:opacity-30"
          aria-label="Next month"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} className="pb-2 text-xs font-semibold text-zinc-500">
            {day}
          </span>
        ))}
        {cells.map((day, index) => {
          if (!day) return <span key={`blank-${index}`} />;
          const key = `${view.year}-${pad(view.month + 1)}-${pad(day)}`;
          const disabled =
            key < min ||
            key > max ||
            (available !== null && !available.has(key));
          const active = key === value;
          return (
            <button
              key={key}
              disabled={disabled}
              onClick={() => onChange(key)}
              aria-pressed={active}
              className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full text-sm transition ${
                active
                  ? "bg-[#d4af37] font-semibold text-black"
                  : disabled
                    ? "cursor-not-allowed text-zinc-700"
                    : "text-white hover:bg-zinc-800"
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
      {checking && (
        <p className="mt-4 text-center text-xs text-zinc-500">
          Checking available dates…
        </p>
      )}
    </div>
  );
}

const fieldLabel =
  "mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500";
const fieldInput =
  "w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 py-3.5 pl-11 pr-4 text-white outline-none placeholder:text-zinc-600 focus:border-[#d4af37]";

export function BookingDialog({
  open,
  initialService,
  onClose,
  onLogin,
}: {
  open: boolean;
  initialService?: Service;
  onClose: () => void;
  onLogin: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(initialService ? 2 : 1);
  const [serviceId, setServiceId] = useState(initialService?._id ?? "");
  const [date, setDate] = useState("");
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [acceptVariablePrice, setAcceptVariablePrice] = useState(false);
  const [created, setCreated] = useState<Booking | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  const business = useQuery({
    queryKey: ["public", "business"],
    queryFn: publicApi.business,
    enabled: open,
    staleTime: 5 * 60_000,
  });
  // Branch is resolved internally and only sent to the endpoints that require it (availability, create booking).
  const branchId = useMemo(
    () => pickDefaultBranch(business.data)?._id ?? "",
    [business.data],
  );
  const services = useQuery({
    queryKey: ["public", "services", "booking"],
    queryFn: () => publicApi.services({ page: 1, limit: 100 }),
    enabled: open,
    staleTime: 2 * 60_000,
  });
  const bookableServices = useMemo(
    () =>
      (services.data?.data || []).filter(
        (service) => service.bookingMode !== "consultation_required",
      ),
    [services.data],
  );
  const selectedService = useMemo(
    () =>
      services.data?.data.find((service) => service._id === serviceId) ||
      (initialService?._id === serviceId ? initialService : undefined),
    [services.data, serviceId, initialService],
  );
  const availability = useQuery({
    queryKey: ["public", "availability", branchId, serviceId, date],
    queryFn: () => publicApi.availability({ branchId, serviceId, date }),
    enabled: open && Boolean(branchId && serviceId && date),
    staleTime: 20_000,
    retry: 1,
  });

  useEffect(() => {
    setSelectedStart(null);
    setEmployeeId(null);
  }, [branchId, serviceId, date]);

  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, [branchId, serviceId, date, selectedStart, employeeId]);

  // Merge every stylist's slots into one list of times; a time can be offered by several stylists.
  const timeOptions = useMemo(() => {
    const byTime = new Map<string, SelectedSlot[]>();
    availability.data?.employees.forEach(({ employee, slots }) => {
      slots.forEach((slot) =>
        byTime.set(slot.startAt, [
          ...(byTime.get(slot.startAt) || []),
          { employee, slot },
        ]),
      );
    });
    return [...byTime.entries()].sort(
      ([a], [b]) => new Date(a).getTime() - new Date(b).getTime(),
    );
  }, [availability.data]);
  const optionsAtTime =
    timeOptions.find(([start]) => start === selectedStart)?.[1] || [];
  const chosen =
    optionsAtTime.find((option) => option.employee.id === employeeId) ||
    optionsAtTime[0] ||
    null;

  const timeZone = availability.data?.timeZone;
  const price =
    chosen?.slot.price ||
    selectedService?.branchService?.priceOverride ||
    selectedService?.price;
  const variablePrice = Boolean(price && price.mode !== "fixed");
  const estimate = estimateMinor(price);
  const advance = advanceMinor(
    selectedService?.branchService?.advancePolicyOverride ??
      selectedService?.advancePolicy,
    estimate,
  );
  const currency = price?.currency || "LKR";
  const maxDate = futureDate(
    business.data?.settings?.booking?.maximumAdvanceDays || 90,
  );

  // Dates with free slots for the chosen service. Re-fetched whenever the service changes.
  // Without a backend endpoint this resolves to null and every future date stays selectable.
  const today = localDateInput();
  const availableDatesQuery = useQuery({
    queryKey: [
      "public",
      "available-dates",
      branchId,
      serviceId,
      today,
      maxDate,
    ],
    queryFn: () =>
      publicApi.availableDates({
        branchId,
        serviceId,
        from: today,
        to: maxDate,
      }),
    // Off until the backend ships /public/availability/dates (set VITE_AVAILABLE_DATES_ENABLED=true then).
    enabled:
      import.meta.env.VITE_AVAILABLE_DATES_ENABLED === "true" &&
      open &&
      Boolean(branchId && serviceId) &&
      step === 2,
    staleTime: 60_000,
    retry: false,
  });
  const availableDates = useMemo(
    () => (availableDatesQuery.data ? new Set(availableDatesQuery.data) : null),
    [availableDatesQuery.data],
  );

  useEffect(() => {
    if (availableDates && date && !availableDates.has(date)) setDate("");
  }, [availableDates, date]);

  const createBooking = useMutation({
    mutationFn: async () => {
      if (!chosen || !selectedService)
        throw new Error("Choose an available time first.");
      return customerApi.createBooking(
        {
          branchId,
          items: [
            {
              serviceId: selectedService._id,
              employeeId: chosen.employee.id,
              startAt: chosen.slot.startAt,
            },
          ],
          ...(chosen.slot.price.mode !== "fixed"
            ? { customerAcceptedVariablePricing: true as const }
            : {}),
          ...(note.trim() ? { customerNote: note.trim() } : {}),
        },
        idempotencyKey.current,
      );
    },
    onSuccess: (booking) => {
      setCreated(booking);
      void queryClient.invalidateQueries({
        queryKey: ["customer", "bookings"],
      });
      void availability.refetch();
    },
  });

  const dismiss = () => {
    setCreated(null);
    setNote("");
    setAcceptVariablePrice(false);
    createBooking.reset();
    onClose();
  };

  const canContinue =
    step === 1
      ? Boolean(branchId && serviceId)
      : step === 2
        ? Boolean(date)
        : step === 3
          ? Boolean(chosen)
          : true;
  const goNext = () => {
    if (step === 4 && !user) return onLogin();
    setStep((value) => Math.min(5, value + 1));
  };
  const goBack = () => setStep((value) => Math.max(1, value - 1));

  const primaryBtn =
    "flex w-full items-center justify-center gap-2 rounded-2xl py-4 font-medium transition";
  const enabledBtn = "bg-[#d4af37] text-black hover:bg-[#b8962a]";
  const disabledBtn = "cursor-not-allowed bg-zinc-900 text-zinc-600";

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={dismiss}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-[34rem] flex-col rounded-t-3xl border border-zinc-800 bg-[#0f0f0f] p-6 shadow-2xl sm:rounded-3xl"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-title"
      >
        <div className="flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#d4af37]" />
            <h2
              id="booking-title"
              className="font-serif text-lg font-semibold text-white"
            >
              Book Appointment
            </h2>
          </div>
          <button
            onClick={dismiss}
            className="rounded-full p-2 text-zinc-500 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {created ? (
          <div className="py-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/50 bg-emerald-500/10">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            </div>
            <h3 className="mt-5 font-serif text-2xl text-white">
              Your booking is{" "}
              {created.status === "pending_advance"
                ? "being held"
                : "confirmed"}
            </h3>
            <p className="mt-2 text-zinc-400">
              Reference{" "}
              <span className="font-mono text-[#d4af37]">
                {created.reference}
              </span>
            </p>
            <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-zinc-800 bg-black p-5 text-left text-sm">
              <p className="text-white">
                {created.items[0]?.serviceSnapshot?.name ||
                  selectedService?.name}
              </p>
              <p className="mt-1 text-zinc-400">
                {formatLongDate(created.startAt, timeZone)} ·{" "}
                {formatTime(created.startAt, timeZone)}
              </p>
              {created.status === "pending_advance" && (
                <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-amber-300">
                  An advance is required. Complete it before the hold expires
                  from your account.
                </p>
              )}
            </div>
            <button
              onClick={dismiss}
              className="mt-7 rounded-xl bg-[#d4af37] px-8 py-3 font-semibold text-black"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            <Stepper step={step} />
            <div className="mt-7 shrink-0 text-center">
              <h3 className="font-serif text-2xl font-semibold text-white">
                {STEP_TEXT[step]?.title ?? "Book Appointment"}
              </h3>
              <p className="mt-1 text-sm text-zinc-500">
                {STEP_TEXT[step]?.subtitle ?? "Complete your booking"}
              </p>
            </div>

            <div className="mt-6 min-h-0 flex-1 overflow-y-auto pr-1">
              {business.isLoading ? (
                <LoadingBlock label="Loading booking options" />
              ) : business.isError ? (
                <ErrorBlock
                  error={business.error}
                  onRetry={() => void business.refetch()}
                />
              ) : !branchId ? (
                <EmptyState
                  title="Online booking is unavailable"
                  message="No branch is currently accepting online appointments."
                />
              ) : (
                <>
                  {step === 1 && (
                    <div className="space-y-4">
                      {services.isLoading ? (
                        <LoadingBlock label="Loading services" />
                      ) : services.isError ? (
                        <ErrorBlock
                          error={services.error}
                          onRetry={() => void services.refetch()}
                        />
                      ) : !bookableServices.length ? (
                        <EmptyState
                          title="No services available"
                          message="No services can be booked online at this branch right now."
                        />
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          {bookableServices.map((service) => {
                            const active = service._id === serviceId;
                            return (
                              <button
                                key={service._id}
                                onClick={() => setServiceId(service._id)}
                                aria-pressed={active}
                                className={`overflow-hidden rounded-2xl border bg-zinc-950 text-left transition ${active ? "border-[#d4af37] ring-1 ring-[#d4af37]" : "border-zinc-800 hover:border-zinc-600"}`}
                              >
                                {service.imageUrl ? (
                                  <img
                                    src={service.imageUrl}
                                    alt=""
                                    loading="lazy"
                                    className="h-24 w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-24 items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-black">
                                    <Scissors className="h-7 w-7 text-[#d4af37]/70" />
                                  </div>
                                )}
                                <div className="p-3">
                                  <p className="text-sm font-semibold text-white">
                                    {service.name}
                                  </p>
                                  <div className="mt-1.5 flex items-center justify-between gap-2">
                                    <span className="text-xs text-zinc-500">
                                      {formatDuration(
                                        service.branchService
                                          ?.durationOverride ||
                                          service.duration,
                                      )}
                                    </span>
                                    <span className="text-right text-sm font-semibold text-[#d4af37]">
                                      {formatPrice(
                                        service.branchService?.priceOverride ||
                                          service.price,
                                      )}
                                    </span>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {step === 2 && (
                    <CalendarPicker
                      value={date}
                      min={today}
                      max={maxDate}
                      available={availableDates}
                      checking={availableDatesQuery.isFetching}
                      onChange={setDate}
                    />
                  )}

                  {step === 3 &&
                    (availability.isLoading ? (
                      <LoadingBlock label="Checking live availability" />
                    ) : availability.isError ? (
                      <ErrorBlock
                        error={availability.error}
                        onRetry={() => void availability.refetch()}
                      />
                    ) : !timeOptions.length ? (
                      <EmptyState
                        title="No times on this date"
                        message="Go back and choose another date."
                      />
                    ) : (
                      <div className="space-y-5">
                        <div className="grid grid-cols-3 gap-3">
                          {timeOptions.map(([start]) => {
                            const active = start === selectedStart;
                            return (
                              <button
                                key={start}
                                onClick={() => {
                                  setSelectedStart(start);
                                  setEmployeeId(null);
                                }}
                                aria-pressed={active}
                                className={`rounded-xl border px-2 py-3.5 text-sm font-semibold transition ${active ? "border-[#d4af37] bg-[#d4af37] text-black" : "border-zinc-800 bg-zinc-900/60 text-white hover:border-zinc-600"}`}
                              >
                                {formatTime(start, timeZone)}
                              </button>
                            );
                          })}
                        </div>
                        {optionsAtTime.length > 1 && (
                          <div>
                            <p className={fieldLabel}>Stylist</p>
                            <div className="flex flex-wrap gap-2">
                              {optionsAtTime.map(({ employee }) => (
                                <button
                                  key={employee.id}
                                  onClick={() => setEmployeeId(employee.id)}
                                  aria-pressed={
                                    chosen?.employee.id === employee.id
                                  }
                                  className={`rounded-full border px-4 py-2 text-sm ${chosen?.employee.id === employee.id ? "border-[#d4af37] bg-[#d4af37]/10 text-[#d4af37]" : "border-zinc-800 text-zinc-300 hover:border-zinc-600"}`}
                                >
                                  {employee.name}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-center gap-5 text-xs text-zinc-500">
                          <span className="flex items-center gap-2">
                            <span className="h-3.5 w-3.5 rounded bg-zinc-800" />
                            Available
                          </span>
                          <span className="flex items-center gap-2">
                            <span className="h-3.5 w-3.5 rounded bg-[#d4af37]" />
                            Selected
                          </span>
                        </div>
                      </div>
                    ))}

                  {step === 4 && (
                    <div className="space-y-5">
                      <div>
                        <label htmlFor="booking-name" className={fieldLabel}>
                          Full name <span className="text-[#d4af37]">*</span>
                        </label>
                        <div className="relative">
                          <UserRound className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                          <input
                            id="booking-name"
                            readOnly
                            value={user?.name ?? ""}
                            placeholder="Sign in to fill your name"
                            className={`${fieldInput} text-zinc-300`}
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="booking-phone" className={fieldLabel}>
                          Mobile number{" "}
                          <span className="text-[#d4af37]">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                          <input
                            id="booking-phone"
                            readOnly
                            value={user?.phone ?? ""}
                            placeholder={
                              user
                                ? "Not set on your account"
                                : "Sign in to fill your number"
                            }
                            className={`${fieldInput} text-zinc-300`}
                          />
                        </div>
                        <p className="mt-2 text-xs text-zinc-600">
                          {user
                            ? "Name and number come from your account."
                            : "You need an account to confirm a booking."}
                        </p>
                      </div>
                      <div>
                        <label htmlFor="booking-note" className={fieldLabel}>
                          Notes{" "}
                          <span className="font-normal normal-case tracking-normal text-zinc-600">
                            (optional)
                          </span>
                        </label>
                        <div className="relative">
                          <FileText className="absolute left-4 top-4 h-4 w-4 text-zinc-500" />
                          <textarea
                            id="booking-note"
                            maxLength={2000}
                            rows={3}
                            value={note}
                            onChange={(event) => setNote(event.target.value)}
                            placeholder="Any special requests..."
                            className={`${fieldInput} resize-none`}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {step === 5 && chosen && selectedService && (
                    <div className="space-y-4">
                      <div className="overflow-hidden rounded-2xl border border-[#d4af37]/30">
                        <p className="bg-[#d4af37]/10 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                          Appointment summary
                        </p>
                        {[
                          ["Service", selectedService.name],
                          [
                            "Date",
                            formatLongDate(chosen.slot.startAt, timeZone),
                          ],
                          ["Time", formatTime(chosen.slot.startAt, timeZone)],
                          ["Duration", formatDuration(chosen.slot.duration)],
                          ["Stylist", chosen.employee.name],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-4 border-t border-zinc-900 px-5 py-3.5 text-sm"
                          >
                            <span className="text-zinc-500">{label}</span>
                            <span className="text-right font-semibold text-white">
                              {value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-zinc-800">
                        <p className="bg-zinc-900/60 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                          Payment
                        </p>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3.5 text-sm">
                          <span className="text-zinc-500">Total Price</span>
                          <span className="font-mono font-semibold text-white">
                            {price ? formatPrice(price) : "-"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3.5 text-sm">
                          <span className="text-zinc-500">Advance Now</span>
                          <span className="font-mono font-semibold text-[#d4af37]">
                            {advance > 0
                              ? formatMoney(advance, currency)
                              : "None required"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3.5 text-sm">
                          <span className="text-zinc-500">
                            Remaining at Salon
                          </span>
                          <span className="font-mono font-semibold text-white">
                            {price?.mode === "fixed" && estimate !== undefined
                              ? formatMoney(
                                  Math.max(estimate - advance, 0),
                                  currency,
                                )
                              : "Confirmed at salon"}
                          </span>
                        </div>
                      </div>
                      {advance > 0 && (
                        <p className="text-xs text-zinc-500">
                          The advance is paid from your account after booking,
                          before the hold expires.
                        </p>
                      )}
                      {variablePrice && (
                        <label className="flex items-start gap-3 text-sm text-zinc-300">
                          <input
                            type="checkbox"
                            checked={acceptVariablePrice}
                            onChange={(event) =>
                              setAcceptVariablePrice(event.target.checked)
                            }
                            className="mt-1 accent-[#d4af37]"
                          />
                          <span>
                            I understand the shown price is an estimate or
                            starting price, and the final price may be confirmed
                            after consultation or service.
                          </span>
                        </label>
                      )}
                      {createBooking.error && (
                        <p className="rounded-xl border border-red-900/50 bg-red-950/20 p-3 text-sm text-red-300">
                          {apiErrorMessage(createBooking.error)}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="mt-6 shrink-0">
              {step === 5 ? (
                <div className="space-y-3">
                  <button
                    disabled={
                      createBooking.isPending ||
                      !chosen ||
                      (variablePrice && !acceptVariablePrice)
                    }
                    onClick={() => createBooking.mutate()}
                    className={`${primaryBtn} ${createBooking.isPending || !chosen || (variablePrice && !acceptVariablePrice) ? disabledBtn : enabledBtn}`}
                  >
                    {createBooking.isPending ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <CreditCard className="h-4 w-4" />
                    )}
                    Confirm Appointment
                  </button>
                  <button
                    onClick={goBack}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-800 py-3.5 text-zinc-400 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Edit Details
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  {step > 1 && (
                    <button
                      onClick={goBack}
                      className="flex items-center gap-2 rounded-2xl border border-zinc-800 px-6 py-4 font-medium text-zinc-300 hover:border-zinc-600"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Back
                    </button>
                  )}
                  <button
                    disabled={!canContinue}
                    onClick={goNext}
                    className={`${primaryBtn} flex-1 ${canContinue ? enabledBtn : disabledBtn}`}
                  >
                    {step === 4
                      ? user
                        ? "Review Booking"
                        : "Sign in to continue"
                      : "Continue"}
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
