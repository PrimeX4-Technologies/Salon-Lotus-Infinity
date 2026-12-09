import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarHeart,
  CheckCircle2,
  LoaderCircle,
  Send,
  X,
} from "lucide-react";

import { apiErrorMessage } from "../../api/client";
import { customerApi } from "../../api/customer";
import { publicApi } from "../../api/public";
import type { InquiryCreateInput } from "../../api/types";
import { useAuth } from "../../auth/AuthProvider";
import { pickDefaultBranch } from "../../lib/branch";
import { futureDate, localDateInput } from "../../lib/format";

type Occasion = "wedding" | "event";

const OCCASIONS: Array<{ value: Occasion; label: string; hint: string }> = [
  {
    value: "wedding",
    label: "Wedding / Bridal",
    hint: "Bridal hair, makeup & dressing",
  },
  {
    value: "event",
    label: "Special occasion",
    hint: "Parties, photoshoots, celebrations",
  },
];

const labelClass =
  "mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500";
const inputClass =
  "w-full rounded-xl border border-zinc-800 bg-black px-3 py-2.5 text-sm text-white outline-none transition focus:border-[#d4af37]";

/** Inquiry for weddings, events and other special occasions (not tied to a catalog item). */
export function EventInquiryDialog({
  open,
  onClose,
  onLogin,
}: {
  open: boolean;
  onClose: () => void;
  onLogin: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [occasion, setOccasion] = useState<Occasion>("wedding");
  const [dateFrom, setDateFrom] = useState(futureDate(14));
  const [dateTo, setDateTo] = useState("");
  const [guests, setGuests] = useState("1");
  const [offsite, setOffsite] = useState(false);
  const [venue, setVenue] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);

  const business = useQuery({
    queryKey: ["public", "business"],
    queryFn: publicApi.business,
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const branchId = pickDefaultBranch(business.data)?._id;

  const partySize = Number.parseInt(guests, 10);
  const guestsValid =
    Number.isInteger(partySize) && partySize >= 1 && partySize <= 500;
  const datesValid = Boolean(dateFrom) && (!dateTo || dateTo >= dateFrom);
  const venueValid = !offsite || venue.trim().length > 0;
  const canSend = guestsValid && datesValid && venueValid;

  const mutation = useMutation({
    mutationFn: () => {
      const input: InquiryCreateInput = {
        type: occasion,
        ...(branchId ? { branchId } : {}),
        preferredDateFrom: dateFrom,
        ...(dateTo ? { preferredDateTo: dateTo } : {}),
        partySize,
        offsite,
        ...(offsite ? { venueAddress: venue.trim() } : {}),
        ...(note.trim() ? { customerNote: note.trim() } : {}),
      };
      return customerApi.createInquiry(input);
    },
    onSuccess: () => {
      setDone(true);
      void queryClient.invalidateQueries({
        queryKey: ["customer", "inquiries"],
      });
    },
  });

  const dismiss = () => {
    setDone(false);
    setNote("");
    setVenue("");
    setOffsite(false);
    setDateTo("");
    setGuests("1");
    mutation.reset();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return (
    // No click-outside dismiss, so a half-written inquiry is not lost by accident.
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-[#0e0e0e] p-6 shadow-2xl sm:rounded-3xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-inquiry-title"
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.25em] text-[#d4af37]">
              <CalendarHeart className="h-4 w-4" />
              Inquiries
            </p>
            <h2
              id="event-inquiry-title"
              className="mt-1 font-serif text-2xl text-white"
            >
              Weddings & special occasions
            </h2>
            <p className="mt-1 text-sm text-zinc-500">
              Tell us about your event and our team will prepare a personalised
              quote.
            </p>
          </div>
          <button
            onClick={dismiss}
            aria-label="Close"
            className="cursor-pointer rounded-full p-2 text-zinc-500 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {done ? (
          <div className="py-10 text-center">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400" />
            <h3 className="mt-5 font-serif text-2xl text-white">
              Inquiry received
            </h3>
            <p className="mt-2 text-sm text-zinc-400">
              Thank you. The salon team will review your request and send you a
              quote. You can follow it under My appointments.
            </p>
            <button
              onClick={dismiss}
              className="mt-7 cursor-pointer rounded-xl bg-[#d4af37] px-8 py-3 font-semibold text-black transition hover:bg-[#b8962a]"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div>
              <span className={labelClass}>Occasion</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {OCCASIONS.map((item) => {
                  const active = occasion === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setOccasion(item.value)}
                      className={`cursor-pointer rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-[#d4af37] bg-[#d4af37]/10"
                          : "border-zinc-800 bg-zinc-950 hover:border-zinc-600"
                      }`}
                    >
                      <p
                        className={`text-sm font-semibold ${active ? "text-[#d4af37]" : "text-white"}`}
                      >
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {item.hint}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelClass}>Preferred date</span>
                <input
                  type="date"
                  min={localDateInput()}
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>
                  Latest date{" "}
                  <span className="font-normal normal-case tracking-normal text-zinc-600">
                    (optional)
                  </span>
                </span>
                <input
                  type="date"
                  min={dateFrom || localDateInput()}
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
            {dateTo && dateTo < dateFrom && (
              <p className="-mt-3 text-xs text-red-300">
                The latest date cannot be before the preferred date.
              </p>
            )}

            <label className="block">
              <span className={labelClass}>Number of guests</span>
              <input
                type="number"
                min={1}
                max={500}
                inputMode="numeric"
                value={guests}
                onChange={(event) => setGuests(event.target.value)}
                className={inputClass}
              />
              {guests !== "" && !guestsValid && (
                <span className="mt-1.5 block text-xs text-red-300">
                  Enter a number between 1 and 500.
                </span>
              )}
            </label>

            <label className="flex cursor-pointer items-center gap-3 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={offsite}
                onChange={(event) => setOffsite(event.target.checked)}
                className="h-4 w-4 cursor-pointer accent-[#d4af37]"
              />
              The event is off-site (at my venue)
            </label>
            {offsite && (
              <label className="block">
                <span className={labelClass}>Venue address</span>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={venue}
                  onChange={(event) => setVenue(event.target.value)}
                  placeholder="Hotel, hall or home address"
                  className={`${inputClass} resize-none`}
                />
              </label>
            )}

            <label className="block">
              <span className={labelClass}>
                Tell us what you need{" "}
                <span className="font-normal normal-case tracking-normal text-zinc-600">
                  (optional)
                </span>
              </span>
              <textarea
                rows={4}
                maxLength={5000}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. Bridal hair & makeup for the bride and 3 bridesmaids"
                className={`${inputClass} resize-none`}
              />
            </label>

            {user && (
              <p className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-400">
                We will contact you using your account details:{" "}
                <span className="text-zinc-200">
                  {user.name}
                  {user.phone ? ` · ${user.phone}` : ""}
                  {user.email ? ` · ${user.email}` : ""}
                </span>
              </p>
            )}

            {mutation.error && (
              <p
                className="rounded-xl border border-red-900/50 bg-red-950/20 p-3 text-sm text-red-300"
                role="alert"
              >
                {apiErrorMessage(mutation.error)}
              </p>
            )}

            {user ? (
              <button
                disabled={!canSend || mutation.isPending}
                onClick={() => mutation.mutate()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#d4af37] py-3 font-semibold text-black transition hover:bg-[#b8962a] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {mutation.isPending ? (
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send inquiry
              </button>
            ) : (
              <button
                onClick={onLogin}
                className="w-full cursor-pointer rounded-xl bg-[#d4af37] py-3 font-semibold text-black transition hover:bg-[#b8962a]"
              >
                Sign in to send inquiry
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
