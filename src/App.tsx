/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from "react";
import { Lock } from "lucide-react";
import { Header } from "./components/Header";
import { HeroOverview } from "./components/HeroOverview";
import { SafeChat } from "./components/SafeChat";
import { EmotionalFirstAid } from "./components/EmotionalFirstAid";
import { AppointmentScheduler } from "./components/AppointmentScheduler";
import { HelplinesAndCampus } from "./components/HelplinesAndCampus";
import { AdminPsychologistPortal } from "./components/AdminPsychologistPortal";
import { TEAM_CREDITS } from "./data/emmaContent";
import type { AppSection } from "./types";

export default function App() {
  const [activeSection, setActiveSection] = useState<AppSection>("inicio");
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  function handleNavigate(section: AppSection) {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-[#B7CCEC] text-[#0B1F3A] flex flex-col">
      <Header activeSection={activeSection} onNavigate={handleNavigate} />

      <main className="flex-1">
        {activeSection === "inicio" && <HeroOverview onNavigate={handleNavigate} />}
        {activeSection === "chat" && <SafeChat onNavigate={handleNavigate} />}
        {activeSection === "auxilios" && <EmotionalFirstAid onNavigate={handleNavigate} />}
        {activeSection === "citas" && <AppointmentScheduler onNavigate={handleNavigate} />}
        {activeSection === "ayuda" && <HelplinesAndCampus onNavigate={handleNavigate} />}
        {activeSection === "admin" && (
          <AdminPsychologistPortal
            onBack={() => handleNavigate("inicio")}
            adminToken={adminToken}
            isAdminAuthenticated={isAdminAuthenticated}
            onAdminAuthSuccess={(token) => {
              setAdminToken(token);
              setIsAdminAuthenticated(true);
            }}
            onAdminLogout={() => {
              setAdminToken(null);
              setIsAdminAuthenticated(false);
            }}
          />
        )}
      </main>

      <footer className="border-t border-[#9DB7DF] bg-[#B7CCEC]">
        <div className="mx-auto max-w-4xl px-4 py-9 sm:px-6">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <p className="font-display text-lg font-extrabold text-[#0B1F3A]">
                EMMA · Plantel CBTIS 304
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#132A4A]">
                Escucha activa, Manos tendidas, Mensaje de bienestar y Acompañamiento.
                Herramienta digital complementaria para el cuidado de la salud mental
                estudiantil; no sustituye la atención psicológica profesional.
              </p>
            </div>

            <div className="md:col-span-4">
              <p className="text-sm font-extrabold text-[#0B1F3A]">
                Equipo del proyecto (3 ACM)
              </p>
              <ul className="mt-2 space-y-1 text-xs leading-relaxed text-[#132A4A]">
                {TEAM_CREDITS.map((member) => (
                  <li key={member}>{member}</li>
                ))}
              </ul>
            </div>

            <div className="md:col-span-3">
              <p className="text-sm font-extrabold text-[#0B1F3A]">Accesos rápidos</p>
              <div className="mt-2.5 flex flex-col items-start gap-2.5 text-sm font-bold text-[#0B1F3A]">
                <button
                  type="button"
                  onClick={() => handleNavigate("chat")}
                  className="hover:underline"
                >
                  Chat anónimo
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate("auxilios")}
                  className="hover:underline"
                >
                  Primeros auxilios emocionales
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate("citas")}
                  className="hover:underline"
                >
                  Citas con psicología escolar
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate("ayuda")}
                  className="hover:underline"
                >
                  Líneas de ayuda 24/7
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Administradores option matching video & screenshot */}
          <div className="mt-8 flex items-center justify-center pt-2">
            <button
              type="button"
              onClick={() => handleNavigate("admin")}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 font-display text-sm font-bold text-[#0B1F3A] transition-colors hover:bg-white/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B1F3A]"
            >
              <Lock className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
              <span>Administradores</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
