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
import { ImageWithFallback } from "../../app/components/figma/ImageWithFallback";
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

// Put the gallery photos in the project's /public/gallery folder (or replace these with full image URLs).
const galleryImages = [
  {
    src: "/gallery/salon-interior.jpg",
    alt: "Salon interior with styling chairs and warm lighting",
  },
  {
    src: "/gallery/hair-styling.jpg",
    alt: "Stylist blow-drying a client's hair",
  },
  {
    src: "/gallery/nail-care.jpg",
    alt: "Manicurist working on a client's nails",
  },
  { src: "/gallery/gallery-4.jpg", alt: "Salon gallery photo 4" },
  { src: "/gallery/gallery-5.jpg", alt: "Salon gallery photo 5" },
  { src: "/gallery/gallery-6.jpg", alt: "Salon gallery photo 6" },
];

// Sample reviews from the Figma design. Replace with real customer reviews.
const testimonials = [
  {
    name: "Sarah Johnson",
    time: "2 weeks ago",
    text: "Absolutely amazing experience! The staff is professional and the ambiance is so luxurious.",
  },
  {
    name: "Michael Chen",
    time: "1 month ago",
    text: "I've been coming here for months. The haircuts are always perfect and the service is top-notch.",
  },
  {
    name: "Emily Davis",
    time: "3 weeks ago",
    text: "Got my bridal makeup done here and I looked stunning! Thank you for making my special day beautiful.",
  },
];

// wa.me needs an international number without "+" or spaces; local Sri Lankan numbers start with 0.
const whatsappUrl = (phone: string): string => {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.startsWith("0") ? `94${digits.slice(1)}` : digits}`;
};

// Opening hours from the Figma design. The API has no opening-hours field yet, so confirm these before launch.
const salonHours = "Mon–Sat: 9:00 AM–8:00 PM · Sun: 10:00 AM–6:00 PM";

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
  const contactAddress = formatAddress(primaryBranch?.address);
  const mapsUrl = contactAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${businessName} ${contactAddress}`)}`
    : undefined;
  const contactItems: ContactItem[] = [
    {
      icon: Phone,
      label: "Phone",
      value: contactPhone || "+1(234) 567-890",
      href: contactPhone
        ? `tel:${contactPhone.replace(/[^\d+]/g, "")}`
        : undefined,
    },
    {
      icon: MessageCircle,
      label: "WhatsApp",
      value: contactPhone || "+1(234) 567-890",
      href: contactPhone ? whatsappUrl(contactPhone) : undefined,
      external: true,
    },
    {
      icon: MapPin,
      label: "Address",
      value: contactAddress || "123 Luxury Street, Beauty District, New York, NY 10001",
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
          <div className="flex h-32 w-32 items-center justify-center rounded-full border border-[#d88a00] sm:h-40 sm:w-40 lg:h-48 lg:w-48">
            <img
              src={overview?.profile.logoUrl || salonLogo}
              alt={`${businessName} logo`}
              className="h-3/5 w-3/5 object-contain"
            />
          </div>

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
          <ol className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {bookingSteps.map(({ icon: Icon, title, description }, index) => (
              <li
                key={title}
                className="relative flex flex-col items-center rounded-2xl border border-zinc-800 bg-[#121212] px-6 pb-8 pt-8 text-center"
              >
                <span
                  className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#d4af37] text-sm font-semibold text-white"
                  aria-label={`Step ${index + 1}`}
                >
                  {index + 1}
                </span>
                <div className="flex h-[75px] w-[75px] items-center justify-center rounded-full bg-[#d4af37]">
                  <Icon className="h-8 w-8 text-black" />
                </div>
                <h3 className="mt-5 text-xl font-medium text-white">{title}</h3>
                <p className="mt-3 text-base leading-6 text-zinc-400">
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
              <div
                key={image.src}
                className="group aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900"
              >
                <ImageWithFallback
                  src={image.src}
                  alt={image.alt}
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
              </div>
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
          <div className="grid gap-6 md:grid-cols-3">
            {testimonials.map((review) => (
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
                  <p className="mt-1 text-sm text-zinc-500">{review.time}</p>
                </figcaption>
              </figure>
            ))}
          </div>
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
              {contactAddress ? (
                <iframe
                  title={`Map showing ${businessName}`}
                  src={`https://www.google.com/maps?q=${encodeURIComponent(`${businessName} ${contactAddress}`)}&output=embed`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="absolute inset-0 h-full w-full border-0"
                />
              ) : (
                <div className="flex h-full min-h-80 flex-col items-center justify-center text-center">
                  <MapPin className="h-12 w-12 text-[#d4af37]" />
                  <p className="mt-4 text-lg text-zinc-300">Map unavailable</p>
                  <p className="mt-2 text-sm text-zinc-600">
                    Contact us for directions
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
