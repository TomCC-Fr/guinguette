import Image from "next/image";
import Link from "next/link";
import { Trees, UtensilsCrossed, Music, Phone, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import Guirlande from "@/components/Guirlande";
import { createServerClient } from "@/lib/supabase-server";
import { ALERT_BANNER, FEATURES, isSeasonOpen } from "@/lib/features";
import { CONTACT } from "@/lib/contact";

const SAGE = "oklch(0.58 0.13 148)";
const INK = "oklch(0.15 0.02 60)";
const MUTED = "oklch(0.45 0.02 60)";

function SectionTitle({ kicker, title, center = false }: { kicker: string; title: string; center?: boolean }) {
  return (
    <div className={`space-y-3 ${center ? "text-center" : ""}`}>
      <p className="font-body text-xs uppercase tracking-[0.3em]" style={{ color: "var(--color-terracotta)" }}>
        {kicker}
      </p>
      <h2 className="font-display text-3xl md:text-5xl font-semibold uppercase tracking-wide leading-tight" style={{ color: INK }}>
        {title}
      </h2>
      <div className={`w-12 h-[2px] rounded-full bg-[oklch(0.58_0.13_148)] ${center ? "mx-auto" : ""}`} />
    </div>
  );
}

export default async function HomePage() {
  const supabase = await createServerClient();
  const today = new Date().toISOString().split("T")[0];
  const seasonOpen = isSeasonOpen();

  const [{ data: nextEvent }, { data: pastEvents }, { data: foodCategories }] = await Promise.all([
    supabase.from("events").select("*").gte("date", today).order("date", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("events").select("id, title, date, image_file, type").lt("date", today)
      .not("image_file", "is", null).order("date", { ascending: false }).limit(8),
    FEATURES.MENU
      ? supabase.from("menu_categories").select("id, name, position, menu_items (id, name, description, price, position)")
          .eq("type", "FOOD").order("position", { ascending: true })
      : Promise.resolve({ data: null }),
  ]);

  // Aperçu de la carte : la catégorie « plats » si elle existe, sinon la première
  const categories = (foodCategories ?? []) as any[];
  const featured = categories.find((c) => /plat/i.test(c.name)) ?? categories[0];
  const menuPreview = (featured?.menu_items ?? [])
    .sort((a: any, b: any) => a.position - b.position)
    .slice(0, 4);

  const photos = [
    { src: "/guinguette/Guinguette3.webp", alt: "La terrasse couverte et ses guirlandes lumineuses" },
    { src: "/guinguette/Guinguette2.jpg", alt: "Un verre entre amis sur la pelouse" },
    { src: "/guinguette/Guinguette1.jpg", alt: "Les transats colorés sur l'herbe" },
  ];

  return (
    <div style={{ backgroundColor: "oklch(0.99 0.008 80)" }}>

      {/* ── BANDEAU ALERTE ── */}
      {ALERT_BANNER.enabled && (
        <div className="text-white text-center py-2.5 px-4 text-sm font-body font-medium tracking-wide"
          style={{ backgroundColor: SAGE }}>
          {ALERT_BANNER.message}
        </div>
      )}

      {/* ── HERO ── */}
      <section className="relative h-[78vh] md:h-[92vh] w-full overflow-hidden">
        <Image
          src="/guinguette/Guinguette1_HD.png"
          alt="La pelouse et les transats de la guinguette du Père Chapuis"
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/35 to-black/20" />
        <Guirlande className="absolute top-0 inset-x-0" />

        <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-center px-6">
          <p className="font-body text-xs md:text-sm uppercase tracking-[0.3em] mb-4 font-semibold text-white/90 drop-shadow">
            Seiches-sur-le-Loir · Au bord du Loir
          </p>
          <h1 className="font-display text-4xl md:text-6xl lg:text-7xl font-semibold uppercase tracking-wider mb-5 max-w-3xl leading-tight text-white drop-shadow-lg">
            La guinguette du Père Chapuis
          </h1>
          <p className="font-body text-base md:text-xl mb-9 max-w-xl leading-relaxed text-white/90 drop-shadow">
            Des transats, un verre bien choisi, une assiette généreuse et de la musique au bord de l&apos;eau.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 items-center w-full sm:w-auto">
            {seasonOpen && FEATURES.RESERVATION ? (
              <Link href="/reservation"
                className="w-full sm:w-auto justify-center inline-flex items-center px-8 py-3.5 rounded-full text-white font-body font-semibold text-sm tracking-wide shadow-lg active:scale-95 transition-all duration-200 hover:brightness-110"
                style={{ backgroundColor: SAGE }}>
                Réserver une table
              </Link>
            ) : (
              <Link href="/menu"
                className="w-full sm:w-auto justify-center inline-flex items-center px-8 py-3.5 rounded-full text-white font-body font-semibold text-sm tracking-wide shadow-lg active:scale-95 transition-all duration-200 hover:brightness-110"
                style={{ backgroundColor: SAGE }}>
                Découvrir la carte
              </Link>
            )}
            <Link href={seasonOpen ? "/planning" : "#souvenirs"}
              className="w-full sm:w-auto justify-center inline-flex items-center px-8 py-3.5 rounded-full border border-white/70 text-white font-body font-semibold text-sm tracking-wide backdrop-blur-sm bg-white/10 hover:bg-white/20 active:scale-95 transition-all duration-200">
              {seasonOpen ? "Voir les événements" : "Souvenirs de la saison"}
            </Link>
          </div>
        </div>

        <a href="#bienvenue" aria-label="Découvrir la guinguette"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/70 hover:text-white">
          <span className="font-body text-xs tracking-widest uppercase">Découvrir</span>
          <svg className="w-4 h-4 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
          </svg>
        </a>
      </section>

      {/* ── BIENVENUE ── */}
      <section id="bienvenue" className="scroll-mt-20 py-16 md:py-28">
        <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center">
          <div className="space-y-6">
            <SectionTitle kicker="Bienvenue" title="Un coin de verdure au bord du Loir" />
            <p className="font-body text-base md:text-lg leading-relaxed" style={{ color: MUTED }}>
              Une grande pelouse, des transats colorés, une terrasse couverte et des guirlandes
              qui s&apos;allument à la tombée du jour. Au Père Chapuis, on prend le temps&nbsp;: un verre
              en terrasse, une planche à partager, un bon plat et un concert pour finir la soirée.
            </p>
            <p className="font-body text-base md:text-lg leading-relaxed" style={{ color: MUTED }}>
              Ici, on met l&apos;accent sur la qualité, dans le verre comme dans l&apos;assiette,
              avec des produits choisis auprès de producteurs du coin.
            </p>
          </div>
          <div className="relative">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl shadow-xl">
              <Image src="/guinguette/Guinguette3.webp" alt="La terrasse couverte et ses guirlandes"
                fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
            <div className="hidden md:block absolute -bottom-8 -left-8 w-44 aspect-square overflow-hidden rounded-2xl border-4 shadow-lg"
              style={{ borderColor: "oklch(0.99 0.008 80)" }}>
              <Image src="/guinguette/Guinguette2.jpg" alt="" fill sizes="176px" className="object-cover" />
            </div>
          </div>
        </div>
      </section>

      {/* ── LES POINTS FORTS ── */}
      <section className="pb-16 md:pb-28">
        <div className="max-w-6xl mx-auto px-6 grid sm:grid-cols-3 gap-4 md:gap-6">
          {[
            { icon: Trees, title: "Les pieds dans l'herbe", text: "Transats, ombre des arbres et vue sur la verdure, à deux pas du Loir." },
            { icon: UtensilsCrossed, title: "Cuisine généreuse", text: "Planches à partager, plats maison et produits de nos fournisseurs locaux." },
            { icon: Music, title: "Concerts & soirées", text: "Groupes live, soirées à thème et retransmissions tout au long de la saison." },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl p-6 md:p-7 space-y-3"
              style={{ backgroundColor: "var(--color-terracotta-light)", border: "1px solid oklch(0.90 0.03 60)" }}>
              <div className="w-11 h-11 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "oklch(0.99 0.008 80)" }}>
                <Icon className="w-5 h-5" strokeWidth={1.8} style={{ color: "var(--color-terracotta)" }} />
              </div>
              <h3 className="font-display text-lg uppercase tracking-wide" style={{ color: INK }}>{title}</h3>
              <p className="font-body text-sm leading-relaxed" style={{ color: MUTED }}>{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── PROCHAIN ÉVÉNEMENT ── */}
      {nextEvent && (
        <section className="py-16 md:py-28" style={{ backgroundColor: "oklch(0.96 0.01 80)", borderTop: "1px solid oklch(0.90 0.01 80)" }}>
          <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center">

            {nextEvent.image_file && (
              <div className="relative overflow-hidden rounded-2xl group shadow-sm">
                <Image
                  src={`/events/${nextEvent.image_file}`}
                  alt={nextEvent.title}
                  width={1200}
                  height={800}
                  className="w-full h-64 md:h-[480px] object-cover transition duration-700 group-hover:scale-105"
                />
              </div>
            )}

            <div className="space-y-6">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-body font-semibold uppercase tracking-widest"
                style={{ backgroundColor: "oklch(0.92 0.05 148)", color: "oklch(0.30 0.10 148)" }}>
                Prochain événement
              </span>

              <div className="space-y-1">
                <p className="font-display text-sm uppercase tracking-[0.2em]" style={{ color: "oklch(0.55 0.02 60)" }}>
                  {new Date(nextEvent.date).toLocaleDateString("fr-FR", { weekday: "long" })}
                </p>
                <div className="flex items-end gap-4">
                  <span className="font-display text-6xl md:text-7xl font-bold leading-none" style={{ color: INK }}>
                    {new Date(nextEvent.date).getDate()}
                  </span>
                  <span className="font-body text-base pb-2" style={{ color: "oklch(0.55 0.02 60)" }}>
                    {new Date(nextEvent.date).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </span>
                </div>
              </div>

              <div className="w-12 h-[2px] rounded-full bg-[oklch(0.58_0.13_148)]" />

              <h2 className="font-display text-3xl md:text-4xl font-semibold uppercase tracking-wide leading-tight" style={{ color: INK }}>
                {nextEvent.title}
              </h2>

              <p className="font-body text-sm" style={{ color: MUTED }}>
                {nextEvent.service === "MIDI" && "Service du midi 🌞"}
                {nextEvent.service === "SOIR" && "Service du soir 🌙"}
                {nextEvent.service === "ALL"  && "Midi 🌞 & Soir 🌙"}
                {nextEvent.heure_debut && <> – à partir de {nextEvent.heure_debut.slice(0, 5)}</>}
              </p>

              <Link href={`/reservation?date=${nextEvent.date}&event=${encodeURIComponent(nextEvent.title)}&service=${nextEvent.service}`}>
                <Button className="mt-2 rounded-full px-8 py-3 text-white font-body font-semibold text-sm tracking-wide border-0 active:scale-95 transition-all duration-200"
                  style={{ backgroundColor: SAGE }}>
                  À mon tour de réserver 🍽️
                </Button>
              </Link>

              <div className="pt-2">
                <Link href="/planning" className="font-body text-sm hover:underline" style={{ color: SAGE }}>
                  Voir tous les événements →
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ── APERÇU DE LA CARTE ── */}
      {menuPreview.length > 0 && (
        <section className="py-16 md:py-28" style={{ backgroundColor: "oklch(0.30 0.05 148)" }}>
          <div className="max-w-6xl mx-auto px-6 grid md:grid-cols-2 gap-10 md:gap-16 items-center">
            <div className="space-y-5 text-white">
              <p className="font-body text-xs uppercase tracking-[0.3em]" style={{ color: "oklch(0.85 0.10 85)" }}>
                Dans l&apos;assiette
              </p>
              <h2 className="font-display text-3xl md:text-5xl font-semibold uppercase tracking-wide leading-tight">
                Un avant-goût de la carte
              </h2>
              <p className="font-body text-base leading-relaxed text-white/75">
                Une carte de saison, simple et généreuse, à accompagner
                d&apos;un bon verre de vin ou d&apos;une bière bien fraîche.
              </p>
              <Link href="/menu"
                className="inline-flex items-center px-7 py-3 rounded-full font-body font-semibold text-sm tracking-wide active:scale-95 transition-all duration-200 hover:brightness-105"
                style={{ backgroundColor: "oklch(0.99 0.008 80)", color: "oklch(0.30 0.05 148)" }}>
                Voir toute la carte →
              </Link>
            </div>

            <div className="rounded-3xl p-6 md:p-8" style={{ backgroundColor: "oklch(0.99 0.008 80)" }}>
              <h3 className="font-display text-lg uppercase tracking-widest mb-2" style={{ color: INK }}>
                {featured?.name}
              </h3>
              {menuPreview.map((item: any) => (
                <div key={item.id} className="flex justify-between items-start gap-4 py-3"
                  style={{ borderBottom: "1px dashed oklch(0.85 0.01 80)" }}>
                  <div className="space-y-0.5">
                    <p className="font-body text-sm font-semibold" style={{ color: "oklch(0.25 0.02 60)" }}>{item.name}</p>
                    {item.description && (
                      <p className="font-body text-xs leading-relaxed" style={{ color: "oklch(0.55 0.02 60)" }}>{item.description}</p>
                    )}
                  </div>
                  {item.price && (
                    <span className="font-body text-sm font-bold whitespace-nowrap" style={{ color: SAGE }}>
                      {Number(item.price).toFixed(2)} €
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── L'AMBIANCE EN IMAGES ── */}
      <section className="py-16 md:py-28">
        <div className="max-w-6xl mx-auto px-6 space-y-10">
          <SectionTitle kicker="L'ambiance" title="Ça se passe comme ça" center />
          <div className="scroll-strip flex md:grid md:grid-cols-3 gap-4 overflow-x-auto -mx-6 px-6 md:mx-0 md:px-0">
            {photos.map((p) => (
              <div key={p.src} className="relative shrink-0 w-[80%] sm:w-[60%] md:w-auto aspect-[4/5] overflow-hidden rounded-2xl group">
                <Image src={p.src} alt={p.alt} fill sizes="(min-width: 768px) 33vw, 80vw"
                  className="object-cover transition duration-700 group-hover:scale-105" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── SOUVENIRS : AFFICHES DES CONCERTS ── */}
      {pastEvents && pastEvents.length > 0 && (
        <section id="souvenirs" className="scroll-mt-20 py-16 md:py-28" style={{ backgroundColor: "oklch(0.96 0.01 80)" }}>
          <div className="max-w-6xl mx-auto px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
              <SectionTitle kicker="Ils sont passés par ici" title="Les souvenirs de la saison" />
              {FEATURES.PLANNING && (
                <Link href="/planning" className="font-body text-sm font-semibold hover:underline" style={{ color: SAGE }}>
                  Tout l&apos;agenda →
                </Link>
              )}
            </div>
            <div className="scroll-strip flex md:grid md:grid-cols-4 gap-4 overflow-x-auto -mx-6 px-6 md:mx-0 md:px-0">
              {pastEvents.map((e: any) => (
                <figure key={e.id} className="shrink-0 w-[62%] sm:w-[40%] md:w-auto space-y-2">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-xl shadow-sm group">
                    <Image src={`/events/${e.image_file}`} alt={e.title} fill sizes="(min-width: 768px) 25vw, 62vw"
                      className="object-cover transition duration-700 group-hover:scale-105" />
                  </div>
                  <figcaption className="px-1">
                    <p className="font-display text-sm uppercase tracking-wide leading-snug" style={{ color: INK }}>{e.title}</p>
                    <p className="font-body text-xs" style={{ color: "oklch(0.55 0.02 60)" }}>
                      {new Date(e.date).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── APPEL FINAL ── */}
      <section className="relative overflow-hidden py-20 md:py-28 text-white text-center" style={{ backgroundColor: "oklch(0.25 0.03 60)" }}>
        <Guirlande className="absolute top-0 inset-x-0 opacity-90" />
        <div className="relative max-w-2xl mx-auto px-6 space-y-6">
          <h2 className="font-display text-3xl md:text-5xl font-semibold uppercase tracking-wide leading-tight">
            {seasonOpen ? "On vous garde une table ?" : "À très vite au bord du Loir"}
          </h2>
          <p className="font-body text-base text-white/75 leading-relaxed">
            {seasonOpen
              ? "Réservez en ligne en deux minutes, ou appelez-nous pour les groupes de plus de 12 personnes."
              : "La guinguette se repose pour l'hiver. Suivez-nous pour connaître la date de réouverture et la programmation de la prochaine saison."}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            {seasonOpen && FEATURES.RESERVATION ? (
              <Link href="/reservation" className="inline-flex justify-center items-center px-8 py-3.5 rounded-full font-body font-semibold text-sm text-white active:scale-95 transition-all hover:brightness-110"
                style={{ backgroundColor: SAGE }}>
                Réserver une table
              </Link>
            ) : (
              <a href={CONTACT.instagram} target="_blank" rel="noopener noreferrer"
                className="inline-flex justify-center items-center px-8 py-3.5 rounded-full font-body font-semibold text-sm text-white active:scale-95 transition-all hover:brightness-110"
                style={{ backgroundColor: SAGE }}>
                Nous suivre sur Instagram
              </a>
            )}
            <a href={CONTACT.phoneHref} className="inline-flex justify-center items-center gap-2 px-8 py-3.5 rounded-full border border-white/40 font-body font-semibold text-sm hover:bg-white/10 active:scale-95 transition-all">
              <Phone className="w-4 h-4" /> {CONTACT.phoneDisplay}
            </a>
            <a href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer"
              className="inline-flex justify-center items-center gap-2 px-8 py-3.5 rounded-full border border-white/40 font-body font-semibold text-sm hover:bg-white/10 active:scale-95 transition-all">
              <MapPin className="w-4 h-4" /> Itinéraire
            </a>
          </div>
        </div>
      </section>

    </div>
  );
}
