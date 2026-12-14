import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, MessageCircle, PackageOpen, X } from "lucide-react";

import { publicApi } from "../../api/public";
import type { ServicePackage } from "../../api/types";
import { formatPrice } from "../../lib/format";
import { ImageSlider } from "../../components/ImageSlider";
import { imageList } from "../../lib/image";

/** Read-only package details, limited to what the admin Packages section manages. */
export function PackageDetailsDialog({
  servicePackage,
  onClose,
  onRequest,
}: {
  servicePackage: ServicePackage | null;
  onClose: () => void;
  onRequest: (servicePackage: ServicePackage) => void;
}) {
  const open = Boolean(servicePackage);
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

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!servicePackage) return null;

  const categoryName = categories.data?.find(
    (category) => category._id === servicePackage.categoryId,
  )?.name;
  const included = (servicePackage.serviceComponents ?? []).flatMap(
    (component) => {
      const service = services.data?.data.find(
        (item) => item._id === component.serviceId,
      );
      return service
        ? [
            {
              id: component.serviceId,
              name: service.name,
              quantity: component.quantity,
              optional: Boolean(component.isOptional),
            },
          ]
        : [];
    },
  );
  const hasComponents = (servicePackage.serviceComponents ?? []).length > 0;
  const heroImages = imageList(servicePackage);

  const rows: Array<[string, string]> = [
    [
      "Type",
      servicePackage.kind.charAt(0).toUpperCase() +
        servicePackage.kind.slice(1),
    ],
    ...(categoryName
      ? ([["Category", categoryName]] as Array<[string, string]>)
      : []),
    ["Price", formatPrice(servicePackage.price)],
  ];

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={onClose}
    >
      <div
        className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-zinc-800 bg-[#0e0e0e] shadow-2xl sm:rounded-3xl"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="package-title"
      >
        <div
          className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#d4af37]/15 via-zinc-950 to-black ${heroImages.length ? "h-48" : "h-32"}`}
        >
          {heroImages.length ? (
            <div className="absolute inset-0">
              <ImageSlider
                images={heroImages}
                alt={servicePackage.name}
                fallback={<PackageOpen className="h-14 w-14 text-[#d4af37]" />}
              />
            </div>
          ) : (
            <PackageOpen className="h-14 w-14 text-[#d4af37]" />
          )}
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute right-4 top-4 cursor-pointer rounded-full p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#d4af37]">
            {servicePackage.kind}
          </p>
          <h2
            id="package-title"
            className="mt-1 font-serif text-2xl text-white"
          >
            {servicePackage.name}
          </h2>
          {servicePackage.description && (
            <p className="mt-3 text-sm leading-6 text-zinc-400">
              {servicePackage.description}
            </p>
          )}

          <dl className="mt-5 divide-y divide-zinc-900 overflow-hidden rounded-2xl border border-zinc-800 bg-black text-sm">
            {rows.map(([label, value]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <dt className="text-zinc-500">{label}</dt>
                <dd
                  className={`text-right font-medium ${label === "Price" ? "text-[#d4af37]" : "text-white"}`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          {hasComponents && (
            <div className="mt-5">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                What&rsquo;s included
              </h3>
              {services.isLoading ? (
                <p className="text-sm text-zinc-600">Loading…</p>
              ) : included.length > 0 ? (
                <ul className="space-y-1.5">
                  {included.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-zinc-200 transition hover:bg-zinc-900"
                    >
                      <Check className="h-4 w-4 shrink-0 text-[#d4af37]" />
                      <span className="flex-1">{item.name}</span>
                      {item.quantity > 1 && (
                        <span className="text-xs text-zinc-500">
                          × {item.quantity}
                        </span>
                      )}
                      {item.optional && (
                        <span className="rounded-md border border-zinc-700 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-zinc-400">
                          Optional
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          )}

          <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              onClick={onClose}
              className="cursor-pointer rounded-xl border border-zinc-800 px-5 py-2.5 text-sm text-zinc-300 transition hover:border-zinc-600 hover:text-white"
            >
              Close
            </button>
            <button
              onClick={() => onRequest(servicePackage)}
              className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#d4af37] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#b8962a]"
            >
              <MessageCircle className="h-4 w-4" />
              Request a consultation
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
