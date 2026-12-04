import { useState } from "react";
import {
  CalendarCheck2,
  HeartHandshake,
  Home,
  Lock,
  Menu,
  MessageCircleHeart,
  PhoneCall,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import type { AppSection } from "../types";

interface HeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
}

export function Header({ activeSection, onNavigate }: HeaderProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  function goTo(section: AppSection) {
    setDrawerOpen(false);
    onNavigate(section);
  }

  async function handleShare() {
    const shareUrl = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({
          title: "EMMA · Apoyo Emocional CBTIS 304",
          text: "Espacio seguro y anónimo de apoyo emocional para estudiantes del CBTIS 304.",
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard if dismissed or unavailable
      }
    }
    if (navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        setShareFeedback("Enlace copiado");
        window.setTimeout(() => setShareFeedback(null), 2500);
      } catch {
        setShareFeedback("Comparte esta página desde tu navegador");
        window.setTimeout(() => setShareFeedback(null), 2500);
      }
    }
  }

  return (
    <>
      {/* Sleek Blue Top Bar */}
      <header className="sticky top-0 z-30 bg-[#5996FF] text-white shadow-xs">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menú rápido"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/25 text-white transition-colors hover:bg-white/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => goTo("inicio")}
              className="font-display text-base font-bold tracking-tight text-white/95 hover:text-white whitespace-nowrap"
            >
              EMMA · CBTIS 304
            </button>
          </div>

          <nav
            aria-label="Accesos rápidos"
            className="hidden md:flex items-center gap-5 text-sm font-medium text-white/85"
          >
            {(
              [
                { id: "inicio", label: "Inicio" },
                { id: "chat", label: "Chatbot" },
                { id: "auxilios", label: "Primeros auxilios" },
                { id: "citas", label: "Citas" },
                { id: "ayuda", label: "Líneas de ayuda" },
              ] as Array<{ id: AppSection; label: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => goTo(item.id)}
                className={`py-1 whitespace-nowrap transition-colors ${
                  activeSection === item.id
                    ? "font-bold text-white underline underline-offset-4"
                    : "hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Slide-out Quick Controls Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-[#0B1F3A]/45 backdrop-blur-[2px]"
          />

          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col justify-between overflow-y-auto bg-gradient-to-b from-[#5996FF] via-[#4787F5] to-[#3676E8] p-5 text-white shadow-2xl">
            <div className="space-y-5">
              {/* Drawer Header Card */}
              <div className="rounded-3xl bg-white/15 p-4 backdrop-blur-sm border border-white/15">
                <div className="flex items-start justify-between gap-2">
                  <div className="h-14 w-14 overflow-hidden rounded-2xl border border-white/40 bg-[#D9F4FE]">
                    <img
                      src="/assets/aistudio/Emblema_de_coraz_n_y_mente_cu_dada_49e1b62e.png"
                      alt="EMMA"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerOpen(false)}
                    aria-label="Cerrar panel"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="mt-3 text-xs font-semibold text-white/90">Controles rápidos</p>
              </div>

              {/* ACCIONES RÁPIDAS */}
              <div>
                <p className="px-2 text-[11px] font-semibold tracking-wider text-white/75 uppercase">
                  Acciones rápidas
                </p>
                <div className="mt-2 space-y-2 rounded-3xl bg-white/12 p-2.5 border border-white/12">
                  <button
                    type="button"
                    onClick={() => goTo("inicio")}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <Home className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Inicio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goTo("chat")}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <MessageCircleHeart className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Chatbot EMMA</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goTo("auxilios")}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Primeros auxilios</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goTo("citas")}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Citas CBTIS 304</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => goTo("ayuda")}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <PhoneCall className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Líneas de ayuda</span>
                  </button>
                </div>
              </div>

              {/* UTILIDADES */}
              <div>
                <p className="px-2 text-[11px] font-semibold tracking-wider text-white/75 uppercase">
                  Utilidades
                </p>
                <div className="mt-2 space-y-2 rounded-3xl bg-white/12 p-2.5 border border-white/12">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setPrivacyOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>Política de privacidad</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span>{shareFeedback ?? "Compartir aplicación"}</span>
                  </button>
                </div>
              </div>
            </div>

            <p className="pt-4 text-center text-xs font-medium text-white/75">
              CBTIS 304 · Apoyo estudiantil
            </p>
          </aside>
        </div>
      )}

      {/* Privacy Policy Modal */}
      {privacyOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Cerrar aviso de privacidad"
            onClick={() => setPrivacyOpen(false)}
            className="fixed inset-0 bg-[#0B1F3A]/50 backdrop-blur-[2px]"
          />
          <div className="relative z-10 w-full max-w-md rounded-3xl border-2 border-[#0B1F3A] bg-[#EFF6FF] p-6 text-[#0B1F3A] shadow-[6px_6px_0px_#0B1F3A]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#163F7A]">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                <h2 id="privacy-modal-title" className="font-display text-lg font-bold">
                  Privacidad en EMMA
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-[#0B1F3A] hover:bg-[#DCE9FA]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#132A4A]">
              <li>· El chat no guarda tu nombre ni crea un historial público.</li>
              <li>· El espacio de desahogo vive solo en tu dispositivo y se borra al instante.</li>
              <li>
                · En las citas, ningún compañero puede ver tu número de control ni el motivo; solo
                la psicóloga del plantel con su acceso en Administradores.
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setPrivacyOpen(false)}
              className="mt-5 min-h-[44px] w-full rounded-xl bg-[#163F7A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0F2D59]"
            >
              Entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
}
