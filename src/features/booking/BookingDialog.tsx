import { useEffect, useMemo, useRef, useState } from "react";
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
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
  Availability,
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
  durationMinutes,
  formatDuration,
  formatMoney,
  formatPrice,
  formatTime,
  futureDate,
  localDateInput,
} from "../../lib/format";

/* ------------------------------------------------------------------ */
/* Same flow as the admin "Create Booking" modal, minus customer pick: */
/* the customer is the signed-in user and only confirms their details. */
/* ------------------------------------------------------------------ */

const STEPS = [
  "Choose Services",
  "Select Professional",
  "Pick a Date",
  "Select Time",
  "Your Details",
  "Review & Confirm",
];
const DESCS = [
  "Select one or more services across categories",
  "Choose a professional for each service, or let us assign one",
  "Select an available appointment date",
  "Pick your preferred time slot",
  "Add your details to make the appointment",
  "Finalize and confirm your appointment",
];

const ANY = "any";
const DISCOVERY_DAYS = 7;
// Back-to-back services may leave at most this long a gap between them.
const MAX_GAP_MS = 30 * 60_000;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_ABBR = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
const pad = (value: number) => String(value).padStart(2, "0");

type Professional = Availability["employees"][number]["employee"];

interface ChainItem {
  service: Service;
  employee: Professional;
  slot: AvailabilitySlot;
}
interface Chain {
  startAt: string;
  endAt: string;
  items: ChainItem[];
}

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

const titleTokens = (title?: string): string[] =>
  (title ?? "")
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

const tokenMatches = (token: string, serviceName: string): boolean => {
  const name = serviceName.trim().toLowerCase();
  return token === name || name.includes(token) || token.includes(name);
};

const initials = (name: string) =>
  name
    .split(" ")
    .map((word) => word[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

const localPhone = (phone?: string | null) =>
  (phone ?? "").replace(/^\+94/, "0").replace(/\D/g, "").slice(0, 10);

const isBookableOnline = (service: Service) =>
  service.bookingMode !== "consultation_required" &&
  service.isOnlineBookable &&
  (service.branchService?.isOnlineBookable ?? true);

const fieldLabel =
  "mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500";
const fieldInput =
  "max-sm:block w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 py-3.5 pl-11 pr-4 text-white outline-none placeholder:text-zinc-600 focus:border-[#d4af37]";

function Stepper({ step }: { step: number }) {
  return (
    <ol
      className="mt-4 flex items-center justify-center gap-1"
      aria-label="Booking progress"
    >
      {STEPS.map((_, index) => (
        <li key={index} className="flex items-center gap-1">
          <span
            aria-current={index === step ? "step" : undefined}
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-all ${
              index < step
                ? "bg-[#b8962a] text-black"
                : index === step
                  ? "bg-[#d4af37] text-black ring-[3px] ring-[#d4af37]/20"
                  : "border border-zinc-700 bg-zinc-800 text-zinc-500"
            }`}
          >
            {index < step ? <Check className="h-3 w-3" /> : index + 1}
          </span>
          {index < STEPS.length - 1 && (
            <span
              className={`h-px w-3 sm:w-5 ${index < step ? "bg-[#d4af37]" : "bg-zinc-700"}`}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

function DatePicker({
  value,
  min,
  max,
  available,
  blocked,
  checking,
  onChange,
}: {
  value: string;
  min: string;
  max: string;
  available: Set<string> | null;
  /** Dates that are shown but cannot be picked: closed days and fully booked days. */
  blocked: (date: string) => "closed" | "full" | null;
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
  const shift = (delta: number) =>
    setView(({ year, month }) => {
      const target = monthIndex(year, month) + delta;
      return { year: Math.floor(target / 12), month: target % 12 };
    });
  const cells: Array<number | null> = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div>
      <div className="mb-3 flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={current <= minIndex}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-serif text-sm font-semibold text-white">
          {MONTH_NAMES[view.month]} {view.year}
        </span>
        <button
          type="button"
          onClick={() => shift(1)}
          disabled={current >= maxIndex}
          className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white disabled:opacity-30"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="mb-1 grid grid-cols-7">
        {DAY_ABBR.map((day) => (
          <div
            key={day}
            className="py-1 text-center text-xs font-semibold text-zinc-500"
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, index) => {
          if (!day) return <div key={`blank-${index}`} />;
          const key = `${view.year}-${pad(view.month + 1)}-${pad(day)}`;
          const blockedReason = blocked(key);
          const disabled =
            key < min ||
            key > max ||
            blockedReason !== null ||
            (available !== null && !available.has(key));
          const active = key === value;
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onChange(key)}
              aria-pressed={active}
              title={
                blockedReason === "closed"
                  ? "Closed"
                  : blockedReason === "full"
                    ? "Fully booked"
                    : undefined
              }
              className={`flex aspect-square items-center justify-center rounded-xl border text-xs font-medium transition-all ${
                active
                  ? "border-[#d4af37] bg-[#d4af37] text-black"
                  : disabled
                    ? `cursor-not-allowed border-transparent text-zinc-600 opacity-50 ${blockedReason === "full" ? "line-through" : ""}`
                    : "border-transparent text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
      {checking && (
        <p className="mt-3 text-center text-xs text-zinc-500">
          Checking available dates…
        </p>
      )}
    </div>
  );
}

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

  const [step, setStep] = useState(initialService ? 1 : 0);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialService ? [initialService._id] : [],
  );
  const [staffMap, setStaffMap] = useState<Record<string, string>>({});
  const [date, setDate] = useState("");
  const [selectedStart, setSelectedStart] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [acceptVariablePrice, setAcceptVariablePrice] = useState(false);
  // Dates found to have no free time for the current selection: kept visible but read-only.
  const [fullDates, setFullDates] = useState<string[]>([]);
  const [created, setCreated] = useState<{
    booking: Booking;
    chain: Chain;
    timeZone?: string;
  } | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  /* ---------- catalog ---------- */
  const business = useQuery({
    queryKey: ["public", "business"],
    queryFn: publicApi.business,
    enabled: open,
    staleTime: 5 * 60_000,
  });
  // Branch is resolved internally; the customer never chooses it.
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
  const categories = useQuery({
    queryKey: ["public", "categories"],
    queryFn: publicApi.categories,
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const serviceCategories = useMemo(
    () =>
      (categories.data ?? []).filter((category) =>
        category.appliesTo.includes("service"),
      ),
    [categories.data],
  );
  const categoryName = useMemo(
    () => new Map(serviceCategories.map((c) => [c._id, c.name])),
    [serviceCategories],
  );
  const bookableServices = useMemo(
    () => (services.data?.data ?? []).filter(isBookableOnline),
    [services.data],
  );
  const visibleServices = bookableServices.filter(
    (service) =>
      categoryFilter === "all" || service.categoryId === categoryFilter,
  );
  const selectedServices = useMemo(
    () =>
      selectedIds
        .map(
          (id) =>
            bookableServices.find((service) => service._id === id) ||
            (initialService?._id === id ? initialService : undefined),
        )
        .filter((service): service is Service => Boolean(service)),
    [selectedIds, bookableServices, initialService],
  );

  const today = localDateInput();
  const maxDate = futureDate(
    business.data?.settings?.booking?.maximumAdvanceDays || 90,
  );

  /* ---------- step 2: professionals ---------- */
  // There is no public staff list, so the professionals offered for a service
  // are read from its live availability over the next few days.
  const discoveryDates = useMemo(
    () => Array.from({ length: DISCOVERY_DAYS }, (_, i) => futureDate(i)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open],
  );
  const discovery = useQueries({
    queries: selectedServices.flatMap((service) =>
      discoveryDates.map((day) => ({
        queryKey: ["public", "availability", branchId, service._id, day, ANY],
        queryFn: () =>
          publicApi.availability({
            branchId,
            serviceId: service._id,
            date: day,
          }),
        enabled: open && step === 1 && Boolean(branchId),
        staleTime: 5 * 60_000,
        retry: false,
      })),
    ),
  });
  const discoveryLoading = discovery.some((query) => query.isLoading);

  /* ---------- steps 3 and 4: live availability ---------- */
  const slotQueries = useQueries({
    queries: selectedServices.map((service) => {
      const pick = staffMap[service._id];
      const employeeId = pick && pick !== ANY ? pick : undefined;
      return {
        queryKey: [
          "public",
          "availability",
          branchId,
          service._id,
          date,
          employeeId ?? ANY,
        ],
        queryFn: () =>
          publicApi.availability({
            branchId,
            serviceId: service._id,
            date,
            ...(employeeId ? { employeeId } : {}),
          }),
        enabled: open && Boolean(branchId && date) && step >= 2,
        staleTime: 20_000,
        retry: 1,
      };
    }),
  });
  // Which staff perform which service: the salon stores a staff member's services as a
  // comma-separated list of service names in their title (the same rule the admin panel uses).
  // Only when no staff member has any service listed is everyone treated as eligible.
  const knownEmployees = [
    ...discovery.flatMap(
      (query) => query.data?.employees.map((entry) => entry.employee) ?? [],
    ),
    ...slotQueries.flatMap(
      (query) => query.data?.employees.map((entry) => entry.employee) ?? [],
    ),
  ];
  const assignmentsConfigured = knownEmployees.some((employee) =>
    titleTokens(employee.title).some((token) =>
      bookableServices.some((service) => tokenMatches(token, service.name)),
    ),
  );
  const eligibleFor = (service: Service, employees: Professional[]) =>
    assignmentsConfigured
      ? employees.filter((employee) =>
          titleTokens(employee.title).some((token) =>
            tokenMatches(token, service.name),
          ),
        )
      : employees;
  const professionalsFor = (serviceIndex: number): Professional[] => {
    const service = selectedServices[serviceIndex];
    if (!service) return [];
    const found = new Map<string, Professional>();
    discoveryDates.forEach((_, dayIndex) => {
      discovery[
        serviceIndex * DISCOVERY_DAYS + dayIndex
      ]?.data?.employees.forEach(({ employee }) =>
        found.set(employee.id, employee),
      );
    });
    return eligibleFor(service, [...found.values()]).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  };
  const slotsLoading = slotQueries.some((query) => query.isLoading);
  const slotsError = slotQueries.find((query) => query.isError)?.error;
  const timeZone = slotQueries[0]?.data?.timeZone;

  // Services are done one after another: each next service must start when the
  // previous one ends (or shortly after). Only complete chains are offered.
  const chains = useMemo<Chain[]>(() => {
    if (!selectedServices.length) return [];
    if (slotQueries.length !== selectedServices.length) return [];
    if (slotQueries.some((query) => !query.data)) return [];
    const pools = slotQueries.map((query, index) => {
      const service = selectedServices[index];
      const employees = (query.data as Availability).employees;
      const allowed = new Set(
        service
          ? eligibleFor(
              service,
              employees.map((entry) => entry.employee),
            ).map((employee) => employee.id)
          : [],
      );
      return employees
        .filter(({ employee }) => allowed.has(employee.id))
        .flatMap(({ employee, slots }) =>
          slots.map((slot) => ({ employee, slot })),
        );
    });
    const byStart = new Map<string, Chain>();
    const firstService = selectedServices[0];
    const firstPool = pools[0];
    if (!firstService || !firstPool) return [];
    for (const first of firstPool) {
      if (byStart.has(first.slot.startAt)) continue;
      const items: ChainItem[] = [{ service: firstService, ...first }];
      let complete = true;
      for (let i = 1; i < selectedServices.length; i += 1) {
        const service = selectedServices[i];
        const pool = pools[i];
        const previous = items[items.length - 1];
        if (!service || !pool || !previous) {
          complete = false;
          break;
        }
        const previousEnd = new Date(previous.slot.endAt).getTime();
        const candidates = pool
          .filter((candidate) => {
            const gap =
              new Date(candidate.slot.startAt).getTime() - previousEnd;
            return gap >= 0 && gap <= MAX_GAP_MS;
          })
          .sort(
            (a, b) =>
              new Date(a.slot.startAt).getTime() -
              new Date(b.slot.startAt).getTime(),
          );
        const next =
          candidates.find(
            (candidate) => candidate.employee.id === previous.employee.id,
          ) ?? candidates[0];
        if (!next) {
          complete = false;
          break;
        }
        items.push({ service, ...next });
      }
      const last = items[items.length - 1];
      if (complete && last) {
        byStart.set(first.slot.startAt, {
          startAt: first.slot.startAt,
          endAt: last.slot.endAt,
          items,
        });
      }
    }
    return [...byStart.values()].sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedServices,
    assignmentsConfigured,
    slotQueries.map((query) => query.dataUpdatedAt).join(),
  ]);
  const chosen =
    chains.find((chain) => chain.startAt === selectedStart) ?? null;

  /* ---------- opening hours: lets booked times stay visible, read-only ---------- */
  const hoursQuery = useQuery({
    queryKey: ["public", "hours", branchId, date || today],
    queryFn: () =>
      publicApi.branchHours({ branchId, effectiveOn: date || today }),
    enabled: open && Boolean(branchId) && step >= 2,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const slotIntervalMinutes =
    business.data?.settings?.booking?.slotIntervalMinutes || 30;
  const weekdayOf = (day: string) =>
    new Date(
      Date.UTC(
        Number(day.slice(0, 4)),
        Number(day.slice(5, 7)) - 1,
        Number(day.slice(8, 10)),
      ),
    ).getUTCDay();
  const closedWeekdays = useMemo(
    () =>
      new Set(
        (hoursQuery.data?.hours?.days ?? [])
          .filter((day) => day.isClosed)
          .map((day) => day.dayOfWeek),
      ),
    [hoursQuery.data],
  );
  const blockedDate = (day: string): "closed" | "full" | null => {
    if (closedWeekdays.has(weekdayOf(day))) return "closed";
    if (fullDates.includes(day)) return "full";
    return null;
  };
  // Every start time the salon is open for on the chosen date (salon time, UTC+05:30).
  const gridStarts = useMemo<string[]>(() => {
    const hours = hoursQuery.data;
    if (!date || !hours?.hours || hours.effectiveOn !== date) return [];
    const day = hours.hours.days.find(
      (entry) => entry.dayOfWeek === weekdayOf(date),
    );
    if (!day || day.isClosed) return [];
    const starts: string[] = [];
    for (const interval of day.intervals) {
      const from =
        Number(interval.start.slice(0, 2)) * 60 +
        Number(interval.start.slice(3, 5));
      const to =
        Number(interval.end.slice(0, 2)) * 60 +
        Number(interval.end.slice(3, 5));
      if (Number.isNaN(from) || Number.isNaN(to)) continue;
      for (let minute = from; minute < to; minute += slotIntervalMinutes) {
        starts.push(
          `${date}T${pad(Math.floor(minute / 60))}:${pad(minute % 60)}:00+05:30`,
        );
      }
    }
    return starts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoursQuery.data, date, slotIntervalMinutes]);
  // Free times are clickable; every other opening time is shown as booked and read-only.
  const timeCells = useMemo(() => {
    const cells = new Map<number, { startAt: string; chain?: Chain }>();
    gridStarts.forEach((startAt) =>
      cells.set(new Date(startAt).getTime(), { startAt }),
    );
    chains.forEach((chain) =>
      cells.set(new Date(chain.startAt).getTime(), {
        startAt: chain.startAt,
        chain,
      }),
    );
    return [...cells.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([, cell]) => cell);
  }, [gridStarts, chains]);

  // Optional "dates with free slots" endpoint (only when the backend ships it).
  const availableDatesQueries = useQueries({
    queries: selectedServices.map((service) => ({
      queryKey: [
        "public",
        "available-dates",
        branchId,
        service._id,
        today,
        maxDate,
      ],
      queryFn: () =>
        publicApi.availableDates({
          branchId,
          serviceId: service._id,
          from: today,
          to: maxDate,
        }),
      enabled:
        import.meta.env.VITE_AVAILABLE_DATES_ENABLED === "true" &&
        open &&
        Boolean(branchId) &&
        step === 2,
      staleTime: 60_000,
      retry: false,
    })),
  });
  const availableDates = useMemo(() => {
    if (!availableDatesQueries.length) return null;
    const lists = availableDatesQueries.map((query) => query.data);
    if (lists.some((list) => !list)) return null;
    const [first, ...rest] = lists as string[][];
    if (!first) return null;
    return new Set(
      first.filter((day) => rest.every((list) => list.includes(day))),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableDatesQueries.map((query) => query.dataUpdatedAt).join()]);

  /* ---------- pricing ---------- */
  const lines = (
    chosen?.items ??
    selectedServices.map((service) => ({
      service,
      slot: undefined as AvailabilitySlot | undefined,
    }))
  ).map((item) => ({
    service: item.service,
    price:
      item.slot?.price ||
      item.service.branchService?.priceOverride ||
      item.service.price,
  }));
  const estimates = lines.map((line) => estimateMinor(line.price));
  const totalMinor = estimates.reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const variablePrice = lines.some((line) => line.price.mode !== "fixed");
  const advanceTotal = lines.reduce(
    (sum, line, index) =>
      sum +
      advanceMinor(
        line.service.branchService?.advancePolicyOverride ??
          line.service.advancePolicy,
        estimates[index],
      ),
    0,
  );
  const currency = lines[0]?.price.currency || "LKR";
  const totalMinutes = selectedServices.reduce(
    (sum, service) =>
      sum +
      durationMinutes(
        service.branchService?.durationOverride || service.duration,
      ),
    0,
  );

  /* ---------- details ---------- */
  useEffect(() => {
    if (!user) return;
    setName((value) => value || user.name || "");
    setPhone((value) => value || localPhone(user.phone));
  }, [user]);

  const nameValid = name.trim().length >= 2;
  const phoneValid = /^\d{10}$/.test(phone);

  useEffect(() => {
    setSelectedStart(null);
  }, [selectedIds, staffMap, date]);
  useEffect(() => {
    setFullDates([]);
  }, [selectedIds, staffMap]);
  const slotsReady =
    slotQueries.length > 0 && slotQueries.every((query) => Boolean(query.data));
  useEffect(() => {
    if (
      date &&
      step >= 2 &&
      slotsReady &&
      !slotsLoading &&
      !slotsError &&
      chains.length === 0
    ) {
      setFullDates((current) =>
        current.includes(date) ? current : [...current, date],
      );
    }
  }, [date, step, slotsReady, slotsLoading, slotsError, chains.length]);
  useEffect(() => {
    idempotencyKey.current = crypto.randomUUID();
  }, [selectedIds, staffMap, date, selectedStart]);
  useEffect(() => {
    if (availableDates && date && !availableDates.has(date)) setDate("");
  }, [availableDates, date]);

  const toggleService = (service: Service) => {
    setSelectedIds((current) =>
      current.includes(service._id)
        ? current.filter((id) => id !== service._id)
        : [...current, service._id],
    );
    setStaffMap((current) => {
      const { [service._id]: _removed, ...rest } = current;
      return rest;
    });
  };

  const createBooking = useMutation({
    mutationFn: async () => {
      if (!chosen) throw new Error("Choose an available time first.");
      const customerNote = [
        `Customer: ${name.trim()}, Phone: ${phone}`,
        note.trim() ? `Notes: ${note.trim()}` : "",
      ]
        .filter(Boolean)
        .join(". ");
      return customerApi.createBooking(
        {
          branchId,
          items: chosen.items.map((item) => ({
            serviceId: item.service._id,
            employeeId: item.employee.id,
            startAt: item.slot.startAt,
          })),
          ...(chosen.items.some((item) => item.slot.price.mode !== "fixed")
            ? { customerAcceptedVariablePricing: true as const }
            : {}),
          customerNote,
        },
        idempotencyKey.current,
      );
    },
    onSuccess: (booking) => {
      if (chosen) setCreated({ booking, chain: chosen, timeZone });
      void queryClient.invalidateQueries({
        queryKey: ["customer", "bookings"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["public", "availability"],
      });
    },
  });

  const dismiss = () => {
    setCreated(null);
    setNote("");
    setAcceptVariablePrice(false);
    createBooking.reset();
    onClose();
  };

  const dateHasNoTimes =
    Boolean(date) &&
    step >= 2 &&
    !slotsLoading &&
    !slotsError &&
    chains.length === 0;

  const canContinue = [
    selectedServices.length > 0,
    true,
    Boolean(date) && !slotsLoading && !slotsError && chains.length > 0,
    Boolean(chosen),
    nameValid && phoneValid,
    true,
  ][step];
  const confirmDisabled =
    createBooking.isPending ||
    !chosen ||
    (variablePrice && !acceptVariablePrice);

  const goNext = () => {
    if (step === 4 && !user) return onLogin();
    setStep((value) => Math.min(STEPS.length - 1, value + 1));
  };
  const goBack = () => setStep((value) => Math.max(0, value - 1));

  const primaryBtn =
    "flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 font-medium transition";
  const enabledBtn = "bg-[#d4af37] text-black hover:bg-[#b8962a]";
  const disabledBtn = "cursor-not-allowed bg-zinc-900 text-zinc-600";

  if (!open) return null;
  return (
    // No click-outside dismiss: a half-finished booking must not be lost by accident.
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        className="flex max-h-[94vh] w-full max-w-2xl flex-col rounded-t-3xl border border-zinc-800 bg-[#0e0e0e] p-5 shadow-2xl sm:rounded-2xl sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-title"
      >
        <div className="flex shrink-0 items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#d4af37]" />
            <h2
              id="booking-title"
              className="font-serif text-base font-semibold text-white"
            >
              Book Appointment
            </h2>
          </div>
          <button
            onClick={dismiss}
            className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {created ? (
          <div className="overflow-y-auto py-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/50 bg-emerald-500/10">
              <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            </div>
            <h3 className="mt-5 font-serif text-2xl text-white">
              Your booking is{" "}
              {created.booking.status === "pending_advance"
                ? "being held"
                : created.booking.status === "requested"
                  ? "requested"
                  : "confirmed"}
            </h3>
            <p className="mt-2 text-zinc-400">
              Reference{" "}
              <span className="font-mono text-[#d4af37]">
                {created.booking.reference}
              </span>
            </p>
            <div className="mx-auto mt-6 max-w-sm space-y-3 rounded-2xl border border-zinc-800 bg-black p-5 text-left text-sm">
              {created.chain.items.map((item) => (
                <div key={item.service._id}>
                  <p className="text-white">{item.service.name}</p>
                  <p className="mt-0.5 text-zinc-400">
                    {formatLongDate(item.slot.startAt, created.timeZone)} ·{" "}
                    {formatTime(item.slot.startAt, created.timeZone)} ·{" "}
                    {item.employee.name}
                  </p>
                </div>
              ))}
              {created.booking.status === "pending_advance" && (
                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-amber-300">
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
            <div className="mb-4 mt-4 shrink-0 text-center">
              <h3 className="font-serif text-base font-semibold text-white">
                {STEPS[step]}
              </h3>
              <p className="mt-0.5 text-xs text-zinc-400">{DESCS[step]}</p>
            </div>

            <div className="min-h-[280px] min-h-0 flex-1 overflow-y-auto pr-0.5">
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
                  {/* Step 0: Choose Services */}
                  {step === 0 &&
                    (services.isLoading ? (
                      <LoadingBlock label="Loading services" />
                    ) : services.isError ? (
                      <ErrorBlock
                        error={services.error}
                        onRetry={() => void services.refetch()}
                      />
                    ) : !bookableServices.length ? (
                      <EmptyState
                        title="No services available"
                        message="No services can be booked online right now."
                      />
                    ) : (
                      <div>
                        {serviceCategories.length > 0 && (
                          <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-2 text-xs">
                            {[
                              { id: "all", name: "All Categories" },
                              ...serviceCategories.map((c) => ({
                                id: c._id,
                                name: c.name,
                              })),
                            ].map((category) => (
                              <button
                                key={category.id}
                                type="button"
                                onClick={() => setCategoryFilter(category.id)}
                                className={`whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition ${
                                  categoryFilter === category.id
                                    ? "bg-[#d4af37] font-semibold text-black"
                                    : "border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-white"
                                }`}
                              >
                                {category.name}
                              </button>
                            ))}
                          </div>
                        )}
                        {selectedServices.length > 0 && (
                          <p className="mb-2 text-xs font-medium text-[#d4af37]">
                            {selectedServices.length} service
                            {selectedServices.length > 1 ? "s" : ""} selected
                            {totalMinor > 0 &&
                              ` — ${variablePrice ? "from " : ""}${formatMoney(totalMinor, currency)} total`}
                          </p>
                        )}
                        <div className="grid max-h-[50vh] grid-cols-1 gap-2.5 overflow-y-auto pr-0.5 sm:grid-cols-2">
                          {visibleServices.map((service) => {
                            const isSelected = selectedIds.includes(
                              service._id,
                            );
                            return (
                              <button
                                key={service._id}
                                type="button"
                                onClick={() => toggleService(service)}
                                aria-pressed={isSelected}
                                className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all ${
                                  isSelected
                                    ? "border-[#d4af37] bg-[#d4af37]/10"
                                    : "border-zinc-800 bg-[#141414] hover:border-zinc-600"
                                }`}
                              >
                                <div className="min-w-0 pr-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <p
                                      className={`text-xs font-semibold ${isSelected ? "text-[#d4af37]" : "text-white"}`}
                                    >
                                      {service.name}
                                    </p>
                                    {service.targetClientGender !== "all" && (
                                      <span
                                        className={`rounded px-1.5 text-[9px] font-semibold ${
                                          service.targetClientGender === "male"
                                            ? "border border-blue-500/20 bg-blue-500/10 text-blue-400"
                                            : "border border-pink-500/20 bg-pink-500/10 text-pink-400"
                                        }`}
                                      >
                                        {service.targetClientGender === "male"
                                          ? "Male Only"
                                          : "Female Only"}
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                                    <span className="text-[11px] text-zinc-400">
                                      {categoryName.get(service.categoryId) ||
                                        "General"}
                                    </span>
                                    <span>•</span>
                                    <span>
                                      {formatDuration(
                                        service.branchService
                                          ?.durationOverride ||
                                          service.duration,
                                      )}
                                    </span>
                                    <span>•</span>
                                    <span className="text-[#d4af37]">
                                      {formatPrice(
                                        service.branchService?.priceOverride ||
                                          service.price,
                                      )}
                                    </span>
                                  </div>
                                </div>
                                <span
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${isSelected ? "border-[#d4af37] bg-[#d4af37]" : "border-zinc-700"}`}
                                >
                                  {isSelected && (
                                    <Check className="h-3 w-3 text-black" />
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                  {/* Step 1: Select Professional */}
                  {step === 1 && (
                    <div className="max-h-[50vh] space-y-4 overflow-y-auto pr-0.5">
                      {discoveryLoading && (
                        <p className="text-center text-xs text-zinc-500">
                          Loading professionals…
                        </p>
                      )}
                      {selectedServices.map((service, serviceIndex) => {
                        const picked = staffMap[service._id] ?? ANY;
                        const professionals = professionalsFor(serviceIndex);
                        return (
                          <div
                            key={service._id}
                            className="space-y-2.5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5"
                          >
                            <div className="border-b border-zinc-800/80 pb-2">
                              <p className="text-xs font-bold uppercase tracking-wider text-white">
                                {service.name}
                              </p>
                              <p className="text-[11px] text-zinc-400">
                                {categoryName.get(service.categoryId) ||
                                  "General"}{" "}
                                •{" "}
                                {formatDuration(
                                  service.branchService?.durationOverride ||
                                    service.duration,
                                )}{" "}
                                •{" "}
                                <span className="text-[#d4af37]">
                                  {formatPrice(
                                    service.branchService?.priceOverride ||
                                      service.price,
                                  )}
                                </span>
                              </p>
                            </div>
                            {professionals.length === 0 &&
                              !discoveryLoading && (
                                <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                                  No professional is available for this service
                                  in the coming days. Please choose another
                                  service or contact the salon.
                                </p>
                              )}
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {[
                                {
                                  id: ANY,
                                  name: "Any professional",
                                  avatarUrl: undefined as string | undefined,
                                },
                                ...professionals.map((p) => ({
                                  id: p.id,
                                  name: p.name,
                                  avatarUrl: p.avatarUrl,
                                })),
                              ].map((professional) => {
                                const isPicked = picked === professional.id;
                                return (
                                  <button
                                    key={professional.id}
                                    type="button"
                                    aria-pressed={isPicked}
                                    onClick={() =>
                                      setStaffMap((current) => ({
                                        ...current,
                                        [service._id]: professional.id,
                                      }))
                                    }
                                    className={`flex flex-col items-center gap-2 rounded-xl border p-3 text-center transition-all ${
                                      isPicked
                                        ? "border-[#d4af37] bg-[#d4af37]/10"
                                        : "border-zinc-800 bg-[#141414] hover:border-zinc-600"
                                    }`}
                                  >
                                    <span
                                      className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border text-xs font-bold ${
                                        isPicked
                                          ? "border-[#d4af37] bg-[#d4af37] text-black"
                                          : "border-zinc-800 bg-zinc-800 text-white"
                                      }`}
                                    >
                                      {professional.avatarUrl ? (
                                        <img
                                          src={professional.avatarUrl}
                                          alt={professional.name}
                                          className="h-full w-full object-cover"
                                        />
                                      ) : professional.id === ANY ? (
                                        <Scissors className="h-4 w-4" />
                                      ) : (
                                        initials(professional.name)
                                      )}
                                    </span>
                                    <span className="w-full truncate px-1 text-xs font-semibold text-white">
                                      {professional.name}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Step 2: Pick a Date */}
                  {step === 2 && (
                    <div>
                      <DatePicker
                        value={date}
                        min={today}
                        max={maxDate}
                        available={availableDates}
                        blocked={blockedDate}
                        checking={availableDatesQueries.some(
                          (q) => q.isFetching,
                        )}
                        onChange={setDate}
                      />
                      <div className="mt-3.5 border-t border-zinc-800 pt-3 text-[11px] text-zinc-400">
                        {slotsLoading && (
                          <span>Checking live availability…</span>
                        )}
                        {slotsError !== undefined && slotsError !== null && (
                          <span className="text-red-300">
                            {apiErrorMessage(slotsError)}
                          </span>
                        )}
                        {dateHasNoTimes && (
                          <span className="text-amber-300">
                            No times are available on this date for the selected
                            services and professionals. Choose another date
                            {selectedServices.length > 1
                              ? " or select fewer services."
                              : "."}
                          </span>
                        )}
                        {date &&
                          !slotsLoading &&
                          !dateHasNoTimes &&
                          !slotsError && (
                            <span className="font-medium text-[#d4af37]">
                              {chains.length} time
                              {chains.length === 1 ? "" : "s"} available
                            </span>
                          )}
                      </div>
                    </div>
                  )}

                  {/* Step 3: Select Time */}
                  {step === 3 &&
                    (slotsLoading ? (
                      <LoadingBlock label="Checking live availability" />
                    ) : slotsError ? (
                      <ErrorBlock
                        error={slotsError}
                        onRetry={() =>
                          void Promise.all(slotQueries.map((q) => q.refetch()))
                        }
                      />
                    ) : !chains.length ? (
                      <EmptyState
                        title="No times on this date"
                        message="Go back and choose another date."
                      />
                    ) : (
                      <div>
                        <div className="mb-3 flex flex-col justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3 text-xs sm:flex-row sm:items-center">
                          <div className="flex items-center gap-2">
                            <Clock3 className="h-4 w-4 shrink-0 text-[#d4af37]" />
                            <span className="text-zinc-300">
                              Total Required Time:{" "}
                              <strong className="text-white">
                                {totalMinutes} mins
                              </strong>{" "}
                              ({selectedServices.length} service
                              {selectedServices.length > 1 ? "s" : ""})
                            </span>
                          </div>
                          {chosen && (
                            <span className="w-fit rounded-lg border border-[#d4af37]/20 bg-[#d4af37]/10 px-2.5 py-1 text-xs font-semibold text-[#d4af37]">
                              Slot: {formatTime(chosen.startAt, timeZone)} —{" "}
                              {formatTime(chosen.endAt, timeZone)}
                            </span>
                          )}
                        </div>
                        <div className="mb-3 grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-3 md:grid-cols-4">
                          {timeCells.map((cell) => {
                            const chain = cell.chain;
                            const active =
                              chain !== undefined &&
                              chain.startAt === selectedStart;
                            return (
                              <button
                                key={cell.startAt}
                                type="button"
                                disabled={!chain}
                                onClick={() =>
                                  chain && setSelectedStart(chain.startAt)
                                }
                                aria-pressed={active}
                                title={chain ? undefined : "Already booked"}
                                className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition-all ${
                                  active
                                    ? "border-[#d4af37] bg-[#d4af37] text-black"
                                    : chain
                                      ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300 hover:border-emerald-400/60"
                                      : "cursor-not-allowed border-zinc-800 bg-zinc-900/50 text-zinc-600 line-through"
                                }`}
                              >
                                {formatTime(cell.startAt, timeZone)}
                              </button>
                            );
                          })}
                        </div>
                        <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                          <span className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm border border-emerald-400/40 bg-emerald-400/20" />
                            Available
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-sm border border-zinc-800 bg-zinc-900" />
                            Booked (not selectable)
                          </span>
                        </div>
                      </div>
                    ))}

                  {/* Step 4: Your Details (no customer selection) */}
                  {step === 4 && (
                    <div className="space-y-5">
                      <div>
                        <label htmlFor="booking-name" className={fieldLabel}>
                          Full name <span className="text-[#d4af37]">*</span>
                        </label>
                        <div className="relative">
                          <UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                          <input
                            id="booking-name"
                            value={name}
                            maxLength={70}
                            autoComplete="name"
                            onChange={(event) =>
                              setName(event.target.value.replace(/[<>{}]/g, ""))
                            }
                            placeholder="Your full name"
                            className={fieldInput}
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="booking-phone" className={fieldLabel}>
                          Mobile number{" "}
                          <span className="text-[#d4af37]">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                          <input
                            id="booking-phone"
                            value={phone}
                            inputMode="numeric"
                            autoComplete="tel"
                            maxLength={10}
                            onChange={(event) =>
                              setPhone(
                                event.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 10),
                              )
                            }
                            placeholder="e.g. 0771234567"
                            className={fieldInput}
                          />
                        </div>
                        {phone && !phoneValid && (
                          <p className="mt-2 text-xs text-red-300">
                            Enter a 10-digit mobile number, such as 0771234567.
                          </p>
                        )}
                        {!user && (
                          <p className="mt-2 text-xs text-zinc-600">
                            You will be asked to sign in before reviewing your
                            booking.
                          </p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="booking-note" className={fieldLabel}>
                          Notes{" "}
                          <span className="font-normal normal-case tracking-normal text-zinc-600">
                            (optional)
                          </span>
                        </label>
                        <div className="relative">
                          <FileText className="pointer-events-none absolute left-4 top-4 h-4 w-4 text-zinc-500" />
                          <textarea
                            id="booking-note"
                            maxLength={1800}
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

                  {/* Step 5: Review & Confirm */}
                  {step === 5 && chosen && (
                    <div className="space-y-4">
                      <div className="overflow-hidden rounded-2xl border border-[#d4af37]/30">
                        <p className="bg-[#d4af37]/10 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                          Appointment summary
                        </p>
                        {[
                          ["Customer", name.trim()],
                          ["Mobile", phone],
                          ["Date", formatLongDate(chosen.startAt, timeZone)],
                          [
                            "Time",
                            `${formatTime(chosen.startAt, timeZone)} — ${formatTime(chosen.endAt, timeZone)}`,
                          ],
                        ].map(([label, value]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between gap-4 border-t border-zinc-900 px-5 py-3 text-sm"
                          >
                            <span className="text-zinc-500">{label}</span>
                            <span className="text-right font-semibold text-white">
                              {value}
                            </span>
                          </div>
                        ))}
                        {chosen.items.map((item) => (
                          <div
                            key={item.service._id}
                            className="flex items-center justify-between gap-4 border-t border-zinc-900 px-5 py-3 text-sm"
                          >
                            <div>
                              <p className="font-semibold text-white">
                                {item.service.name}
                              </p>
                              <p className="text-xs text-zinc-500">
                                {formatTime(item.slot.startAt, timeZone)} ·{" "}
                                {formatDuration(item.slot.duration)} ·{" "}
                                {item.employee.name}
                              </p>
                            </div>
                            <span className="font-mono text-[#d4af37]">
                              {formatPrice(item.slot.price)}
                            </span>
                          </div>
                        ))}
                      </div>
                      <div className="overflow-hidden rounded-2xl border border-zinc-800">
                        <p className="bg-zinc-900/60 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                          Payment
                        </p>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3 text-sm">
                          <span className="text-zinc-500">Total Price</span>
                          <span className="font-mono font-semibold text-white">
                            {totalMinor > 0
                              ? `${variablePrice ? "From " : ""}${formatMoney(totalMinor, currency)}`
                              : "Price on consultation"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3 text-sm">
                          <span className="text-zinc-500">Advance Now</span>
                          <span className="font-mono font-semibold text-[#d4af37]">
                            {advanceTotal > 0
                              ? formatMoney(advanceTotal, currency)
                              : "None required"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-zinc-900 px-5 py-3 text-sm">
                          <span className="text-zinc-500">
                            Remaining at Salon
                          </span>
                          <span className="font-mono font-semibold text-white">
                            {!variablePrice && totalMinor > 0
                              ? formatMoney(
                                  Math.max(totalMinor - advanceTotal, 0),
                                  currency,
                                )
                              : "Confirmed at salon"}
                          </span>
                        </div>
                      </div>
                      {advanceTotal > 0 && (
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

            <div className="mt-5 shrink-0">
              {step === STEPS.length - 1 ? (
                <div className="space-y-3">
                  <button
                    disabled={confirmDisabled}
                    onClick={() => createBooking.mutate()}
                    className={`${primaryBtn} ${confirmDisabled ? disabledBtn : enabledBtn}`}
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
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-800 py-3 text-zinc-400 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Edit Details
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  {step > 0 && (
                    <button
                      onClick={goBack}
                      className="flex items-center gap-2 rounded-2xl border border-zinc-800 px-6 py-3.5 font-medium text-zinc-300 hover:border-zinc-600"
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
