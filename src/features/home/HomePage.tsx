import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Scissors,
  Sparkles,
  Star,
  Users,
} from "lucide-react";

import { publicApi } from "../../api/public";
import type { Product, Service, ServicePackage } from "../../api/types";
import salonLogo from "../../app/images/salon_logo.webp";
import {
  EmptyState,
  ErrorBlock,
  LoadingBlock,
} from "../../components/AsyncState";
import { formatAddress } from "../../lib/format";
import { FeaturedServiceCard } from "../catalog/CatalogCards";

const whyChooseUs = [
  {
    icon: Award,
    title: "Expert Stylists",
    description: "Certified professionals with years of experience",
  },
  {
    icon: Sparkles,
    title: "Premium Products",
    description: "Only the finest luxury beauty brands",
  },
  {
    icon: Users,
    title: "Personalized Care",
    description: "Tailored services for every client",
  },
  {
    icon: CheckCircle2,
    title: "Hygiene First",
    description: "Sanitized tools and clean environment",
  },
];

const bookingSteps = [
  {
    icon: Scissors,
    title: "Select Service",
    description: "Choose from our range of premium services",
  },
  {
    icon: CalendarDays,
    title: "Choose Time",
    description: "Pick your preferred date and time slot",
  },
  {
    icon: CreditCard,
    title: "Pay Advance",
    description: "Secure your booking with a small deposit",
  },
  {
    icon: CheckCircle2,
    title: "Confirm Booking",
    description: "Receive instant confirmation via SMS",
  },
];

// Gallery photos. Drop image files into src/app/images/gallery/ and they are bundled
// automatically (this works under any deployment base path). Files in /public/gallery are
// used only if nothing is bundled. Tiles whose image cannot load show a placeholder.
const bundledGallery = Object.entries(
  import.meta.glob("../../app/images/gallery/*.{jpg,jpeg,png,webp,avif}", {
    eager: true,
    import: "default",
  }) as Record<string, string>,
)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, src], index) => ({
    src,
    alt: `Salon gallery photo ${index + 1}`,
    key: path,
  }));

// Default gallery photos (supports both full https:// URLs and filenames in /public/gallery).
const publicGalleryFiles: ReadonlyArray<readonly [string, string]> = [
  [
    "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80",
    "Salon interior with styling chairs and warm lighting",
  ],
  [
    "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=900&q=80",
    "Stylist blow-drying and styling a client's hair",
  ],
  [
    "https://images.unsplash.com/photo-1605497788044-5a32c7078486?auto=format&fit=crop&w=900&q=80",
    "Men's haircut and grooming session",
  ],
  [
    "https://plus.unsplash.com/premium_photo-1677098576199-971c398f5403?auto=format&fit=crop&w=900&q=80",
    "Children's haircut at the salon",
  ],
  [
    "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?auto=format&fit=crop&w=900&q=80",
    "Bridal and glam makeup session",
  ],
  [
    "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=900&q=80",
    "Hair coloring and luxury salon care",
  ],
];

const galleryImages =
  bundledGallery.length > 0
    ? bundledGallery
    : publicGalleryFiles.map(([file, alt]) => ({
        // Support full external URLs directly; otherwise serve from BASE_URL/gallery/.
        src: /^https?:\/\//i.test(file)
          ? file
          : `${import.meta.env.BASE_URL}gallery/${file}`,
        alt,
        key: file,
      }));

function GalleryTile({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="group aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 transition hover:border-[#d4af37]/60 hover:shadow-lg hover:shadow-[#d4af37]/10">
      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-zinc-950 to-black px-4 text-center">
          <Sparkles className="h-10 w-10 text-[#d4af37]/50" />
          <p className="mt-3 text-xs text-zinc-600">Photo coming soon</p>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      )}
    </div>
  );
}

// SAMPLE reviews (Sri Lankan names and places). Replace with real customer reviews before launch.
const testimonials = [
  {
    name: "Nimali Perera",
    place: "Pugoda",
    time: "2 weeks ago",
    text: "Booked my bridal hair and makeup for our Poruwa ceremony and everything was perfect. The team was so patient and I felt like a queen all day!",
  },
  {
    name: "Kasun Fernando",
    place: "Gampaha",
    time: "1 month ago",
    text: "Best haircut I've had in years. I booked online for Saturday morning, there was no waiting, and the stylist understood exactly what I wanted.",
  },
  {
    name: "Sanduni Wickramasinghe",
    place: "Colombo",
    time: "3 weeks ago",
    text: "Lovely, clean salon with a really relaxing atmosphere. My keratin treatment came out beautifully and my hair still feels silky weeks later.",
  },
  {
    name: "Dilani Jayasuriya",
    place: "Veyangoda",
    time: "1 week ago",
    text: "Came in before Avurudu for a hair treatment and nails. Friendly staff, great service, and I got so many compliments at the family get-together.",
  },
  {
    name: "Tharindu Silva",
    place: "Nittambuwa",
    time: "2 months ago",
    text: "Professional staff, hygienic tools and fair prices. Online booking made it very easy, and they sent a reminder before my appointment.",
  },
  {
    name: "Ishara Rajapaksha",
    place: "Minuwangoda",
    time: "5 days ago",
    text: "I showed a photo of the colour I wanted and it came out exactly the same. Worth the trip, and I'm already booking my next visit!",
  },
];

function usePageSize() {
  const query = "(min-width: 768px)";
  const [size, setSize] = useState(() =>
    typeof window !== "undefined" && window.matchMedia(query).matches ? 3 : 1,
  );
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setSize(media.matches ? 3 : 1);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return size;
}

function TestimonialsCarousel({ items }: { items: typeof testimonials }) {
  const pageSize = usePageSize();
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const [page, setPage] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = Math.min(page, pages - 1);
  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (pages < 2 || paused || reduceMotion) return;
    const id = window.setInterval(
      () => setPage((value) => (Math.min(value, pages - 1) + 1) % pages),
      6000,
    );
    return () => window.clearInterval(id);
  }, [pages, paused, reduceMotion]);

  const visible = items.slice(
    current * pageSize,
    current * pageSize + pageSize,
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        key={`${pageSize}-${current}`}
        className="grid gap-6 duration-700 animate-in fade-in slide-in-from-right-8 motion-reduce:animate-none md:grid-cols-3"
      >
        {visible.map((review) => (
          <figure
            key={review.name}
            className="flex flex-col rounded-2xl border border-zinc-800 bg-[#121212] p-6"
          >
            <div
              className="flex gap-1"
              role="img"
              aria-label="Rated 5 out of 5 stars"
            >
              {Array.from({ length: 5 }, (_, index) => (
                <Star
                  key={index}
                  className="h-5 w-5 fill-[#d88a00] text-[#d88a00]"
                />
              ))}
            </div>
            <blockquote className="mt-5 flex-1 text-base leading-7 text-zinc-200">
              {review.text}
            </blockquote>
            <figcaption className="mt-5 border-t border-zinc-800 pt-4">
              <p className="font-medium text-white">{review.name}</p>
              <p className="mt-1 text-sm text-zinc-500">
                {review.place} · {review.time}
              </p>
            </figcaption>
          </figure>
        ))}
      </div>
      {pages > 1 && (
        <div className="mt-8 flex justify-center gap-2">
          {Array.from({ length: pages }, (_, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Show reviews ${index + 1} of ${pages}`}
              aria-current={index === current}
              onClick={() => setPage(index)}
              className={`h-2 rounded-full transition-all duration-300 ${
                index === current
                  ? "w-7 bg-[#d4af37]"
                  : "w-2 bg-zinc-700 hover:bg-zinc-500"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// wa.me needs an international number without "+" or spaces; local Sri Lankan numbers start with 0.
const whatsappUrl = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.startsWith("0") ? `94${digits.slice(1)}` : digits}`;
};

// Opening hours from the Figma design. The API has no opening-hours field yet, so confirm these before launch.
const salonHours = "Mon - Sun: 9:00 AM - 9:00 PM";

interface ContactItem {
  icon: typeof Phone;
  label: string;
  value: string;
  href?: string;
  external?: boolean;
}

interface HomePageProps {
  onBook: (service?: Service) => void;
  onInquire: (item: Service | Product | ServicePackage) => void;
}

export function HomePage({ onBook, onInquire }: HomePageProps) {
  const business = useQuery({
    queryKey: ["public", "business"],
    queryFn: publicApi.business,
    staleTime: 5 * 60_000,
  });
  const services = useQuery({
    queryKey: ["public", "services", "featured"],
    queryFn: () => publicApi.services({ page: 1, limit: 8 }),
    staleTime: 2 * 60_000,
  });

  const overview = business.data;
  const primaryBranch =
    overview?.branches.find((branch) => branch.isPrimary) ||
    overview?.branches[0];
  const businessName = overview?.profile.name || "Salon Lotus Infinity";
  const contactPhone = primaryBranch?.phone || overview?.profile.phone;
  const contactEmail = primaryBranch?.email || overview?.profile.email;
  // Branch address first, then the registered business address.
  const contactAddress =
    formatAddress(primaryBranch?.address) ||
    formatAddress(overview?.profile.registeredAddress) ||
    "11/A, Main Street, Pugoda, Sri Lanka";

  const mapsUrl = "https://maps.app.goo.gl/Myh8RzLanGx5RvVCA";
  const mapEmbedUrl =
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3960.284872248858!2d80.12029280000002!3d6.975677699999999!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3ae3ab0059732353%3A0xdda27b6b970ed265!2sSalon%20lotus%20infinty!5e0!3m2!1sen!2slk!4v1796824189419!5m2!1sen!2slk";
  const contactItems: ContactItem[] = [
    {
      icon: Phone,
      label: "Phone",
      value: contactPhone || "077 280 2413",
      href: contactPhone
        ? `tel:${contactPhone.replace(/[^\d+]/g, "")}`
        : undefined,
    },
    {
      icon: MessageCircle,
      label: "WhatsApp",
      value: contactPhone || "077 280 2413",
      href: contactPhone ? whatsappUrl(contactPhone) : undefined,
      external: true,
    },
    {
      icon: MapPin,
      label: "Address",
      value: contactAddress || "11/A, main street, Pugoda, Sri Lanka",
      href: mapsUrl,
      external: true,
    },
    {
      icon: Clock,
      label: "Hours",
      value: salonHours,
    },
  ];

  return (
    <main>
      {/* HERO — matches Figma Site: glow backdrop, ringed sparkle icon, serif title, amber tagline, gold CTA */}
      <section className="relative flex min-h-[calc(100vh-4.5rem)] items-center justify-center overflow-hidden px-4 py-20 text-center">
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
        >
          <div className="absolute -left-24 top-1/4 h-[28rem] w-[28rem] rounded-full bg-amber-500/10 blur-3xl" />
          <div className="absolute -bottom-32 -right-24 h-[40rem] w-[40rem] rounded-full bg-amber-500/[0.06] blur-3xl" />
        </div>

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center">
          <img
            src={overview?.profile.logoUrl || salonLogo}
            alt={`${businessName} logo`}
            className="-translate-y-3 h-32 w-32 object-contain sm:-translate-y-5 sm:h-44 sm:w-44 lg:h-56 lg:w-56"
          />

          <h1 className="mt-10 font-serif text-5xl font-normal leading-tight tracking-[0.04em] text-white sm:text-6xl lg:text-8xl">
            {businessName}
          </h1>

          <p className="mt-4 flex items-center justify-center gap-4 text-lg text-[#d88a00] sm:text-xl">
            <span>Hair</span>
            <span aria-hidden="true" className="text-xs">
              •
            </span>
            <span>Nails</span>
            <span aria-hidden="true" className="text-xs">
              •
            </span>
            <span>Beauty</span>
          </p>

          <p className="mt-8 max-w-[52rem] text-base leading-7 text-zinc-300 sm:text-xl sm:leading-9">
            Experience the epitome of luxury and elegance. Where beauty meets
            perfection, and every visit transforms you into your most radiant
            self.
          </p>

          <button
            onClick={() => onBook()}
            className="mt-12 rounded-xl bg-[#d4af37] px-10 py-5 text-lg font-medium text-black transition hover:bg-[#b8962a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d4af37]"
          >
            Book Appointment
          </button>
        </div>
      </section>

      <section className="border-t border-zinc-900 px-4 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              Popular Services
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
          </div>
          {services.isLoading ? (
            <LoadingBlock label="Loading services" />
          ) : services.isError ? (
            <ErrorBlock
              error={services.error}
              onRetry={() => void services.refetch()}
            />
          ) : services.data?.data.length ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {services.data.data.map((service) => (
                <FeaturedServiceCard
                  key={service._id}
                  service={service}
                  onBook={onBook}
                  onInquire={onInquire}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Services are being prepared"
              message="Please check back soon or contact the salon."
            />
          )}
        </div>
      </section>

      <section className="border-t border-zinc-900 px-4 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              Why Choose Us
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
          </div>
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {whyChooseUs.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="flex flex-col items-center text-center"
              >
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#d4af37]">
                  <Icon className="h-9 w-9 text-black" />
                </div>
                <h3 className="mt-6 text-xl font-medium text-white">{title}</h3>
                <p className="mt-3 max-w-[16rem] text-base leading-6 text-zinc-400">
                  {description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-900 px-4 py-20 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              How to Book
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
            <p className="mt-6 text-lg text-zinc-400">
              Simple booking in 4 steps
            </p>
          </div>
          <ol className="mx-auto grid max-w-6xl grid-cols-4 gap-1.5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-4">
            {bookingSteps.map(({ icon: Icon, title, description }, index) => (
              <li
                key={title}
                className="relative flex min-w-0 flex-col items-center rounded-xl border border-zinc-800 bg-[#121212] px-1.5 pb-3 pt-6 text-center sm:rounded-2xl sm:px-6 sm:pb-8 sm:pt-8"
              >
                <span
                  className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-[#d4af37] text-[10px] font-semibold text-white sm:right-4 sm:top-4 sm:h-9 sm:w-9 sm:border-2 sm:text-sm"
                  aria-label={`Step ${index + 1}`}
                >
                  {index + 1}
                </span>
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#d4af37] sm:h-[75px] sm:w-[75px]">
                  <Icon className="h-5 w-5 text-black sm:h-8 sm:w-8" />
                </div>
                <h3 className="mt-2 text-xs font-medium leading-tight text-white sm:mt-5 sm:text-xl sm:leading-normal">
                  {title}
                </h3>
                <p className="mt-1 text-[10px] leading-snug text-zinc-400 sm:mt-3 sm:text-base sm:leading-6">
                  {description}
                </p>
              </li>
            ))}
          </ol>
          <div className="mt-14 text-center">
            <button
              onClick={() => onBook()}
              className="rounded-xl bg-[#d4af37] px-10 py-4 text-lg font-medium text-black transition hover:bg-[#b8962a] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d4af37]"
            >
              Start Booking
            </button>
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-900 bg-[#0a0a0a] px-4 py-20 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-[96rem]">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              Our Gallery
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
            <p className="mt-6 text-lg text-zinc-400">
              Glimpse of our work and luxury ambiance
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {galleryImages.map((image) => (
              <GalleryTile key={image.key} src={image.src} alt={image.alt} />
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-900 px-4 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              What Clients Say
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
          </div>
          <TestimonialsCarousel items={testimonials} />
        </div>
      </section>

      <section className="border-t border-zinc-900 bg-[#0a0a0a] px-4 py-20 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mb-14 text-center">
            <h2 className="font-serif text-4xl text-white md:text-5xl">
              Get In Touch
            </h2>
            <div className="mx-auto mt-4 h-[3px] w-[120px] rounded-full bg-[#d4af37]" />
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-5">
              {business.isLoading ? (
                <LoadingBlock label="Loading contact details" />
              ) : (
                contactItems.map(
                  ({ icon: Icon, label, value, href, external }) => {
                    const content = (
                      <>
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#d4af37]">
                          <Icon className="h-6 w-6 text-black" />
                        </span>

                        <span className="min-w-0">
                          <span className="block text-xl font-medium text-white">
                            {label}
                          </span>

                          <span className="mt-1 block break-words text-zinc-400">
                            {value}
                          </span>
                        </span>
                      </>
                    );

                    const cardClass =
                      "flex items-center gap-5 rounded-2xl border border-zinc-800 bg-[#121212] p-6 transition hover:border-[#d4af37]/70";

                    return href ? (
                      <a
                        key={label}
                        href={href}
                        target={external ? "_blank" : undefined}
                        rel={external ? "noopener noreferrer" : undefined}
                        className={cardClass}
                      >
                        {content}
                      </a>
                    ) : (
                      <div key={label} className={cardClass}>
                        {content}
                      </div>
                    );
                  },
                )
              )}
            </div>

            <div className="relative min-h-80 overflow-hidden rounded-2xl border border-zinc-800 bg-[#121212]">
              <iframe
                title={`Map showing ${businessName}`}
                src={mapEmbedUrl}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="absolute inset-0 h-full w-full border-0"
              />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
